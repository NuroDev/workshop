import { safeFetch } from '@result/fetch';
import { Result } from 'better-result';
import { z } from 'zod';

const DigestSchema = z.object({
	md5: z.string(),
	size: z.number(),
});

export type SpkDigest = z.infer<typeof DigestSchema>;

/** A year. An SPK filename carries its version, so a digest never changes. */
const DIGEST_MAX_AGE = 31_536_000;

function toHex(buffer: ArrayBuffer): string {
	return [...new Uint8Array(buffer)]
		.map((byte) => byte.toString(16).padStart(2, '0'))
		.join('');
}

/**
 * Hashes an SPK so the catalog can carry the `md5` and `size` Package Center
 * expects; Tailscale publishes neither.
 *
 * The package is streamed through `crypto.DigestStream` rather than buffered,
 * and the result is cached under `cacheKey` (a URL on this Worker's own
 * origin), so a 40 MB download happens once per release per colo instead of on
 * every Package Center refresh.
 */
export async function fetchSpkDigest(options: {
	cacheKey: string;
	url: string;
}): Promise<Result<SpkDigest, Error>> {
	const cacheKey = new Request(options.cacheKey);

	const cached = await caches.default.match(cacheKey);
	if (cached) {
		const parsed = DigestSchema.safeParse(await cached.json());
		if (parsed.success) return Result.ok(parsed.data);
	}

	const response = await safeFetch(options.url, { timeout: 60_000 });
	if (response.isErr())
		return Result.err(
			new Error(`SPK fetch failed: ${response.error.message}`, {
				cause: response.error,
			}),
		);

	const body = response.value.body;
	if (!body) return Result.err(new Error('SPK response carried no body'));

	let size = 0;
	const counter = new TransformStream<Uint8Array, Uint8Array>({
		transform(chunk, controller) {
			size += chunk.byteLength;
			controller.enqueue(chunk);
		},
	});

	const stream = new crypto.DigestStream('MD5');

	try {
		await body.pipeThrough(counter).pipeTo(stream);
	} catch (error) {
		return Result.err(new Error('SPK download failed mid-stream', { cause: error }));
	}

	const digest: SpkDigest = {
		md5: toHex(await stream.digest),
		size,
	};

	await caches.default.put(
		cacheKey,
		new Response(JSON.stringify(digest), {
			headers: {
				'Cache-Control': `public, max-age=${DIGEST_MAX_AGE}`,
				'Content-Type': 'application/json',
			},
		}),
	);

	return Result.ok(digest);
}
