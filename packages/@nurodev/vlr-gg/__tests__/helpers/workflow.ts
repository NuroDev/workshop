import { env } from 'cloudflare:workers';

/**
 * Builds a Workflow binding that only has the methods given.
 */
export function buildWorkflow(
	methods: Record<string, (options: never) => Promise<object>>,
): Workflow {
	const stubs = new Map<string | symbol, object>(Object.entries(methods));
	return new Proxy(env.TRACKER, {
		get: (_binding, method) => stubs.get(method),
	});
}
