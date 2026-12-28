import { Result } from 'better-result';

import { recordMultipart } from '#/lib/database.ts';
import type { Reservation } from '#/lib/database.ts';
import type { Deadline } from '#/lib/deadline.ts';
import { attempt, fail } from '#/lib/errors.ts';
import type { CacheError } from '#/lib/errors.ts';
import { PART_SIZE } from '#/lib/limits.ts';

export interface BlobUploadOptions {
	deadline: Deadline;
	env: Pick<Cloudflare.Env, 'ARTIFACTS' | 'INDEX'>;
	limit: number;
	reservation: Reservation;
}

/**
 * Uploads a blob of unknown size to R2, and holds at most one part of it in memory. A
 * blob that fits in one part needs no multipart upload.
 */
export class BlobUpload {
	readonly #options: BlobUploadOptions;
	readonly #parts: Array<R2UploadedPart> = [];
	#multipart: R2MultipartUpload | null = null;
	#part = new Uint8Array(PART_SIZE);
	#partSize = 0;
	#size = 0;

	constructor(options: BlobUploadOptions) {
		this.#options = options;
	}

	async write(chunk: Uint8Array): Promise<Result<void, CacheError>> {
		return Result.gen(async function* (this: BlobUpload) {
			this.#size += chunk.length;
			if (this.#size > this.#options.limit) return fail('size_limit');

			let rest = chunk;
			while (rest.length > 0) {
				if (this.#partSize === PART_SIZE) {
					yield* Result.await(this.#uploadPart());
				}

				const next = rest.subarray(0, PART_SIZE - this.#partSize);
				this.#part.set(next, this.#partSize);
				this.#partSize += next.length;
				rest = rest.subarray(next.length);
			}

			return Result.ok();
		}, this);
	}

	/**
	 * Uploads what is left, and completes the object.
	 *
	 * @returns The size of the blob, in bytes
	 */
	async finish(): Promise<Result<number, CacheError>> {
		return Result.gen(async function* (this: BlobUpload) {
			const { deadline, env, reservation } = this.#options;
			const multipart = this.#multipart;
			if (multipart === null) {
				const blob = this.#part.subarray(0, this.#partSize);
				yield* Result.await(
					deadline.run(
						attempt(async () =>
							env.ARTIFACTS.put(reservation.blobObject, blob),
						),
					),
				);
				return Result.ok(this.#size);
			}

			yield* Result.await(this.#uploadPart());
			yield* Result.await(
				deadline.run(attempt(async () => multipart.complete(this.#parts))),
			);
			return Result.ok(this.#size);
		}, this);
	}

	async #uploadPart(): Promise<Result<void, CacheError>> {
		return Result.gen(async function* (this: BlobUpload) {
			const multipart = yield* Result.await(this.#open());
			const part = this.#part.subarray(0, this.#partSize);
			const uploaded = yield* Result.await(
				this.#options.deadline.run(
					attempt(async () =>
						multipart.uploadPart(this.#parts.length + 1, part),
					),
				),
			);

			this.#parts.push(uploaded);
			this.#part = new Uint8Array(PART_SIZE);
			this.#partSize = 0;
			return Result.ok();
		}, this);
	}

	async #open(): Promise<Result<R2MultipartUpload, CacheError>> {
		if (this.#multipart) return Result.ok(this.#multipart);

		return Result.gen(async function* (this: BlobUpload) {
			const { deadline, env, reservation } = this.#options;
			const multipart = yield* Result.await(
				deadline.run(
					attempt(async () =>
						env.ARTIFACTS.createMultipartUpload(reservation.blobObject),
					),
				),
			);
			const recorded = await deadline.run(
				recordMultipart(env.INDEX, reservation.id, multipart.uploadId),
			);
			if (recorded.isErr()) {
				// Cleanup does not know this upload. If the abort fails too, the lifecycle rule of the
				// bucket removes it.
				await deadline.run(attempt(async () => multipart.abort()));
				return Result.err(recorded.error);
			}

			this.#multipart = multipart;
			return Result.ok(multipart);
		}, this);
	}
}
