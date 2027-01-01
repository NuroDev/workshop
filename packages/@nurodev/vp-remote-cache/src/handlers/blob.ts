import { Result } from 'better-result';

import type { HandlerContext, Reply } from '#/handlers/types.ts';
import { selectBlob } from '#/lib/database.ts';
import { attempt, fail, toUnavailable } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';

/**
 * Streams the output of a task.
 */
export async function readBlob(
	{ deadline, env, scope }: HandlerContext,
	blobId: string,
): Promise<Result<Reply, CacheError>> {
	return Result.gen(async function* () {
		const entry = yield* Result.await(
			deadline.run(selectBlob(env.INDEX, scope.scope_id, blobId)),
		);
		const found = await deadline.run(
			attempt(async () => env.ARTIFACTS.get(entry.blob_object)),
		);
		const object = yield* found.mapError(toUnavailable);
		if (object === null) return fail('blob_missing');
		if (object.size !== entry.blob_size) {
			void attempt(async () => object.body.cancel());
			return fail('unavailable');
		}

		return Result.ok({
			outcome: 'blob' as const,
			response: new Response(object.body, {
				headers: {
					'Cache-Control': 'no-store',
					'Content-Length': String(object.size),
					'Content-Type': 'application/octet-stream',
				},
			}),
		});
	});
}
