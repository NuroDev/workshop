import { describe, it } from 'vite-plus/test';

import { Admission } from '#/lib/admission.ts';
import type { AdmissionOptions } from '#/lib/admission.ts';
import { Deadline } from '#/lib/deadline.ts';
import { getCode } from '#/tests/helpers/result.ts';

const LONG_MS = 60_000;

const OPTIONS = {
	pollMs: 5,
	read: {
		slots: 1,
		waitMs: 0,
	},
	store: {
		slots: 1,
		waitMs: LONG_MS,
	},
} as const satisfies AdmissionOptions;

describe('`Admission`', () => {
	it('bounds stores and reads apart', async ({ expect }) => {
		using deadline = new Deadline(LONG_MS);
		const admission = new Admission(OPTIONS);

		const store = await admission.acquire('store', deadline);
		const read = await admission.acquire('read', deadline);
		const full = await admission.acquire('read', deadline);
		expect([store, read, full].map(getCode)).toEqual([
			null,
			null,
			'concurrency_limit',
		]);
	});

	it('gives a slot back once, however often it is disposed', async ({ expect }) => {
		using deadline = new Deadline(LONG_MS);
		const admission = new Admission(OPTIONS);
		const first = await admission.acquire('read', deadline);
		first.tap((slot) => {
			slot[Symbol.dispose]();
			slot[Symbol.dispose]();
		});

		const second = await admission.acquire('read', deadline);
		const third = await admission.acquire('read', deadline);
		expect([second, third].map(getCode)).toEqual([null, 'concurrency_limit']);
	});

	it('serves a burst in turn', async ({ expect }) => {
		using deadline = new Deadline(LONG_MS);
		const admission = new Admission(OPTIONS);
		let running = 0;
		let most = 0;

		async function store(): Promise<string | null> {
			const acquired = await admission.acquire('store', deadline);
			running++;
			most = Math.max(most, running);
			await new Promise((resolve) => {
				setTimeout(resolve, 2);
			});
			running--;
			acquired.tap((slot) => slot[Symbol.dispose]());
			return getCode(acquired);
		}

		const codes = await Promise.all(
			Array.from(
				{
					length: 5,
				},
				store,
			),
		);
		expect(codes).toEqual([null, null, null, null, null]);
		expect(most).toBe(1);
	});

	it('fails when no slot frees up in time', async ({ expect }) => {
		using deadline = new Deadline(LONG_MS);
		const admission = new Admission({
			...OPTIONS,
			store: {
				slots: 0,
				waitMs: 20,
			},
		});
		const startedAt = Date.now();

		const waited = await admission.acquire('store', deadline);
		expect(getCode(waited)).toBe('concurrency_limit');
		expect(Date.now() - startedAt).toBeGreaterThanOrEqual(20);
	});

	it('stops waiting when the deadline passes', async ({ expect }) => {
		using deadline = new Deadline(20);
		const admission = new Admission(OPTIONS);
		await admission.acquire('store', deadline);

		const waited = await admission.acquire('store', deadline);
		expect(getCode(waited)).toBe('deadline');

		const late = await admission.acquire('read', deadline);
		expect(getCode(late)).toBe('deadline');
	});

	it('allows 2 stores and 32 reads by default', async ({ expect }) => {
		using deadline = new Deadline(100);
		const admission = new Admission();

		const stores = await Promise.all(
			Array.from(
				{
					length: 3,
				},
				async () => admission.acquire('store', deadline),
			),
		);
		expect(stores.map(getCode)).toEqual([null, null, 'deadline']);

		using later = new Deadline(100);
		const reads = await Promise.all(
			Array.from(
				{
					length: 33,
				},
				async () => admission.acquire('read', later),
			),
		);
		expect(reads.filter((read) => read.isOk())).toHaveLength(32);
	});
});
