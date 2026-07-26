import { describe, expect, it, vi } from 'vitest';
import { cf } from '~/index';
import {
	getWorkerDefinition,
	isNanoflareWorker,
	WORKER_DEFINITION,
	worker,
} from '~/worker';

const noopCtx = { waitUntil: () => {} };

describe('cf', () => {
	it('namespaces the resource declarations', () => {
		expect(cf.worker).toBe(worker);
	});
});

describe('worker', () => {
	it('returns a usable workerd handler', async () => {
		const declared = cf.worker({
			fetch: () => Response.json({ ok: true }),
			name: 'my-worker',
		});

		const response = await declared.fetch(
			new Request('http://worker.test/'),
			{},
			noopCtx,
		);
		expect(await response.json()).toStrictEqual({ ok: true });
	});

	it('passes request, env and ctx straight through', async () => {
		const fetchHandler = vi.fn(() => new Response('ok'));
		const declared = cf.worker({ fetch: fetchHandler, name: 'passthrough' });
		const request = new Request('http://worker.test/path');
		const env = { GREETING: 'hei' };

		await declared.fetch(request, env, noopCtx);

		expect(fetchHandler).toHaveBeenCalledWith(request, env, noopCtx);
	});

	it('carries the configuration minus the handler', () => {
		const declared = cf.worker({
			bindings: { GREETING: { text: 'hei' } },
			compatibilityDate: '2026-06-01',
			compatibilityFlags: ['nodejs_compat'],
			fetch: () => new Response('ok'),
			name: 'configured',
		});

		expect(getWorkerDefinition(declared)).toStrictEqual({
			bindings: { GREETING: { text: 'hei' } },
			compatibilityDate: '2026-06-01',
			compatibilityFlags: ['nodejs_compat'],
			name: 'configured',
		});
	});

	it('exposes only `fetch` as an own enumerable key', () => {
		// workerd inspects the default export's own properties and rejects
		// non-handler values, so configuration must not be enumerable.
		const declared = cf.worker({ fetch: () => new Response('ok'), name: 'clean' });

		expect(Object.keys(declared)).toStrictEqual(['fetch']);
		expect(JSON.parse(JSON.stringify(declared))).toStrictEqual({});
	});

	it('uses a registry symbol so a bundled copy is still readable', () => {
		const declared = cf.worker({ fetch: () => new Response('ok'), name: 'bundled' });

		// A separate copy of the module resolves the same global symbol.
		const keyFromElsewhere = Symbol.for('nanoflare.worker-definition');
		expect(keyFromElsewhere).toBe(WORKER_DEFINITION);
		expect(
			(declared as unknown as Record<symbol, unknown>)[keyFromElsewhere],
		).toBeDefined();
	});

	it('freezes the definition against mutation', () => {
		const declared = cf.worker({ fetch: () => new Response('ok'), name: 'frozen' });
		const definition = getWorkerDefinition(declared);

		expect(Object.isFrozen(definition)).toBe(true);
	});

	it('snapshots options, so later mutation of the caller object is ignored', () => {
		const options = {
			compatibilityFlags: ['nodejs_compat'],
			fetch: () => new Response('ok'),
			name: 'snapshot',
		};
		const declared = cf.worker(options);
		options.name = 'changed';

		expect(getWorkerDefinition(declared)?.name).toBe('snapshot');
	});

	it('omits absent optional fields rather than setting them undefined', () => {
		const declared = cf.worker({ fetch: () => new Response('ok'), name: 'minimal' });

		expect(getWorkerDefinition(declared)).toStrictEqual({ name: 'minimal' });
	});
});

describe('getWorkerDefinition / isNanoflareWorker', () => {
	it('recognises a declared worker', () => {
		const declared = cf.worker({ fetch: () => new Response('ok'), name: 'declared' });

		expect(isNanoflareWorker(declared)).toBe(true);
	});

	it('returns undefined for a plain worker module', () => {
		const classic = { fetch: () => new Response('ok') };

		expect(getWorkerDefinition(classic)).toBeUndefined();
		expect(isNanoflareWorker(classic)).toBe(false);
	});

	it('handles non-object values without throwing', () => {
		for (const value of [undefined, null, 'nope', 42, Symbol('x'), () => {}]) {
			expect(getWorkerDefinition(value)).toBeUndefined();
			expect(isNanoflareWorker(value)).toBe(false);
		}
	});
});
