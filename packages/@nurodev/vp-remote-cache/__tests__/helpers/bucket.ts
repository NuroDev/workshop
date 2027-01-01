import { env } from 'cloudflare:workers';

/**
 * Wraps the R2 binding, with some of its methods replaced.
 */
export function overrideBucket(overrides: Partial<R2Bucket>): R2Bucket {
	return new Proxy(env.ARTIFACTS, {
		get: (target, name: keyof R2Bucket) => {
			const method = overrides[name] ?? target[name];
			return method.bind(target);
		},
	});
}
