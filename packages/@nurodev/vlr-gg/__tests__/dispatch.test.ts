import { describe, it } from 'vite-plus/test';

import { dispatchMatches } from '#/lib/dispatch.ts';
import { buildWorkflow } from '#/tests/helpers/workflow.ts';

describe('dispatchMatches', () => {
	it('is an error when an instance fails for another reason than that it exists', async ({
		expect,
	}) => {
		const workflow = buildWorkflow({
			createBatch: async () => ({
				created: [],
				errors: [
					{
						code: 10_405,
						index: 0,
						message: 'already exists',
					},
					{
						code: 10_001,
						index: 1,
						message: 'internal error',
					},
				],
			}),
		});

		const result = await dispatchMatches(workflow, [1, 2]);
		expect(result).toMatchObject({
			error: {
				_tag: 'DispatchError',
				cause: [
					{
						code: 10_001,
					},
				],
				message: expect.stringContaining('internal error'),
			},
		});
	});

	it('is an error when the binding rejects the batch', async ({ expect }) => {
		const workflow = buildWorkflow({
			createBatch: async () => {
				throw new Error('rate limited');
			},
		});

		const result = await dispatchMatches(workflow, [1]);
		expect(result).toMatchObject({
			error: {
				_tag: 'DispatchError',
				message: expect.stringContaining('rate limited'),
			},
		});
	});

	it('is an error when the binding cannot read an existing instance', async ({
		expect,
	}) => {
		const workflow = buildWorkflow({
			createBatch: async () => ({
				created: [],
				errors: [
					{
						code: 10_405,
						index: 0,
						message: 'already exists',
					},
				],
			}),
			get: async () => {
				throw new Error('not reachable');
			},
		});

		const result = await dispatchMatches(workflow, [1]);
		expect(result).toMatchObject({
			error: {
				_tag: 'DispatchError',
				message: expect.stringContaining('not reachable'),
			},
		});
	});
});
