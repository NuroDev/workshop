import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { describe, it } from 'vite-plus/test';

import plugin from '../workflows.mjs';

RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({
	languageOptions: { parserOptions: { lang: 'ts' } },
});

const workflow = (body: string): string => `
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers';

export class Tracker extends WorkflowEntrypoint<Env> {
	async run(event: WorkflowEvent<unknown>, step: WorkflowStep): Promise<void> {
		${body}
	}
}
`;

const replayed = (call: string): RegExp =>
	new RegExp(
		`^\`${call.replaceAll(/[().]/g, String.raw`\$&`)}\` outside \`step\\.do\``,
	);

tester.run('workflows/deterministic-replay', plugin.rules['deterministic-replay'], {
	invalid: [
		...[
			['Date.now()', 'Date.now()'],
			['Date()', 'Date()'],
			['new Date()', 'new Date()'],
			['Math.random()', 'Math.random()'],
			['crypto.randomUUID()', 'crypto.randomUUID()'],
			['crypto.getRandomValues(new Uint8Array(4))', 'crypto.getRandomValues()'],
			['performance.now()', 'performance.now()'],
			['fetch("https://vlr.gg")', 'fetch()'],
			['globalThis.fetch("https://vlr.gg")', 'fetch()'],
			['globalThis.crypto.randomUUID()', 'crypto.randomUUID()'],
			['new globalThis.Date()', 'new Date()'],
		].map(([code, name]) => ({
			code: workflow(`const value = ${code};`),
			errors: [{ message: replayed(name) }],
			name: `${code} in run`,
		})),
		{
			code: workflow('const ids = [1, 2].map(() => Math.random());'),
			errors: [{ message: replayed('Math.random()') }],
			name: 'nested callback in run',
		},
		{
			code: workflow("await step.sleep('wait', Date.now() + 1000);"),
			errors: [{ message: replayed('Date.now()') }],
			name: 'step.sleep argument',
		},
		{
			code: `
				import { WorkflowEntrypoint } from 'cloudflare:workers';
				class Tracker extends WorkflowEntrypoint {
					async run(event, s) { return Date.now(); }
				}
			`,
			errors: 1,
			name: 'run with a step parameter not named step',
		},
		{
			code: `
				import * as workers from 'cloudflare:workers';
				class Tracker extends workers.WorkflowEntrypoint {
					async run() { return Math.random(); }
				}
			`,
			errors: 1,
			name: 'namespace import',
		},
		{
			code: `
				import type { WorkflowStep } from 'cloudflare:workers';
				export async function waitFor(s: WorkflowStep): Promise<void> {
					await s.sleep('wait', Date.now());
				}
			`,
			errors: 1,
			name: 'helper with a parameter typed WorkflowStep',
		},
		{
			code: `
				import type { WorkflowStep } from 'cloudflare:workers';
				interface Options { step: WorkflowStep }
				export async function waitFor({ step }: Options): Promise<void> {
					await step.sleep('wait', crypto.randomUUID());
				}
			`,
			errors: 1,
			name: 'helper that destructures step',
		},
	],
	valid: [
		{
			code: workflow(
				"const now = await step.do('now', async () => Date.now());\nconst id = await step.do('id', { retries: { limit: 1, delay: 1 } }, async () => globalThis.crypto.randomUUID());",
			),
			name: 'inside step.do callbacks',
		},
		{
			code: workflow(
				"await step.do('ids', async () => [1, 2].map(() => Math.random()));",
			),
			name: 'nested callback inside step.do',
		},
		{
			code: `
				export function range(start: number, end: number, step: number): number[] {
					return Array.from({ length: Math.ceil((end - start) / step) }, () => Math.random());
				}
			`,
			name: 'parameter named step outside a Workflow module',
		},
		{
			code: `
				import type { WorkflowStep } from 'cloudflare:workers';
				export function jitter(base: number, step: number): number {
					return base + step * Math.random();
				}
			`,
			name: 'parameter named step with a non-Workflow type',
		},
		{
			code: `
				import { WorkflowEntrypoint } from 'cloudflare:workers';
				class Tracker extends WorkflowEntrypoint {
					async load(): Promise<Response> { return fetch('https://vlr.gg'); }
				}
			`,
			name: 'Workflow method that does not take the step',
		},
		{
			code: `
				import { WorkerEntrypoint } from 'cloudflare:workers';
				class Api extends WorkerEntrypoint {
					async run(): Promise<number> { return Date.now(); }
				}
			`,
			name: 'run on a class that is not a Workflow',
		},
	],
});
