import { Result } from 'better-result';
import type { Context, Hono, MiddlewareHandler } from 'hono';
import { createFactory } from 'hono/factory';

import { readBlob } from '#/handlers/blob.ts';
import { fetchEntries } from '#/handlers/fetch.ts';
import { storeEntry } from '#/handlers/store.ts';
import type { HandlerContext, Reply } from '#/handlers/types.ts';
import type { Admission } from '#/lib/admission.ts';
import { checkCacheToken } from '#/lib/cache-token.ts';
import { getScope } from '#/lib/database.ts';
import { Deadline } from '#/lib/deadline.ts';
import { CacheError, errorResponse, fail } from '#/lib/errors.ts';
import type { ErrorCode } from '#/lib/errors.ts';
import type { GithubKeys } from '#/lib/github-keys.ts';
import type { Limits } from '#/lib/limits.ts';
import { authorizeWrite } from '#/lib/write-policy.ts';
import type { WriteIdentity } from '#/lib/write-policy.ts';
import { logger } from '#/logger.ts';

const READ_DEADLINE_MS = 15_000;

const NAMESPACE = ':namespace{[a-z0-9][a-z0-9-]{0,62}}';

type Operation = 'blob' | 'fetch' | 'store';

export interface Services {
	admission: Admission;
	keys: GithubKeys;
	limits: Limits;
}

interface AppEnv {
	Bindings: Cloudflare.Env;
	Variables: {
		context: HandlerContext;
		identity?: WriteIdentity;
		namespace?: string;
		operation?: Operation;
		replied: Result<Reply, CacheError>;
	};
}

type NamespacePath = '/projects/:namespace';

const factory = createFactory<AppEnv, NamespacePath>({
	defaultAppOptions: {
		getPath,
	},
});

function getPath(request: Request): string {
	const { pathname, search } = new URL(request.url);
	return `${pathname}${search}`;
}

const answer = factory.defineMiddleware(async (c, next) => {
	const startedAt = Date.now();
	await next();

	const requestId = crypto.randomUUID();
	c.res.headers.set('X-Request-Id', requestId);

	const { replied } = c.var;
	const { status } = c.res;
	const error = status >= 500 && replied.isErr() ? replied.error : undefined;
	logger.router[error ? 'warn' : 'info']('Answered {operation} with {status}', {
		durationMs: Date.now() - startedAt,
		error,
		identity: c.var.identity,
		namespace: c.var.namespace ?? 'unknown',
		operation: c.var.operation ?? 'unknown',
		outcome: replied.match<ErrorCode | Reply['outcome']>({
			err: ({ code }) => code,
			ok: ({ outcome }) => outcome,
		}),
		requestId,
		status,
	});
});

// Hono sends a `HEAD` request to a `GET` route too.
const getOnly = factory.defineMiddleware(async (c, next) =>
	c.req.method === 'GET' ? next() : c.notFound(),
);

function respond(c: Context<AppEnv>, replied: Result<Reply, CacheError>): Response {
	c.set('replied', replied);
	return replied.match({
		err: errorResponse,
		ok: ({ response }) => response,
	});
}

/**
 * Builds the function that answers a request. Every route needs the cache token, and
 * answers with a plain-text error when it fails.
 */
export function createApp({ admission, keys, limits }: Services): Hono<AppEnv>['fetch'] {
	function admit(operation: Operation): MiddlewareHandler<AppEnv, NamespacePath> {
		return factory.defineMiddleware(async (c, next) => {
			const namespace = c.req.param('namespace');
			c.set('namespace', namespace);
			c.set('operation', operation);

			const admitted = await Result.gen(async function* () {
				yield* Result.await(
					checkCacheToken(
						c.req.header('X-Remote-Cache-Token'),
						c.env.CACHE_TOKEN,
					),
				);

				const isStore = operation === 'store';
				using deadline = new Deadline(
					isStore
						? limits.deadlineMs
						: Math.min(limits.deadlineMs, READ_DEADLINE_MS),
					c.req.raw.signal,
				);
				using _slot = yield* Result.await(
					admission.acquire(isStore ? 'store' : 'read', deadline),
				);
				const scope = yield* Result.await(
					deadline.run(getScope(c.env.INDEX, namespace)),
				);
				c.set('context', {
					ctx: c.executionCtx,
					deadline,
					env: c.env,
					limits,
					request: c.req.raw,
					scope,
				});

				await next();
				return Result.ok();
			});
			return admitted.match({
				err: (error) => respond(c, Result.err(error)),
				ok: () => undefined,
			});
		});
	}

	const fetchHandler = factory.defineHandler(async (c) =>
		respond(c, await fetchEntries(c.var.context)),
	);

	const storeHandler = factory.defineHandler(async (c) => {
		const { context } = c.var;
		const authorizing = authorizeWrite(context.request, context.scope, keys);
		context.ctx.waitUntil(authorizing);

		const stored = await Result.gen(async function* () {
			const identity = yield* Result.await(context.deadline.run(authorizing));
			c.set('identity', identity);

			const reply = yield* Result.await(storeEntry(context, identity));
			return Result.ok(reply);
		});
		return respond(c, stored);
	});

	const app = factory
		.createApp()
		.use(answer)
		.post(`/projects/${NAMESPACE}/fetch`, admit('fetch'), fetchHandler)
		.post(`/projects/${NAMESPACE}/store`, admit('store'), storeHandler)
		.get(
			`/projects/${NAMESPACE}/blob/:blobId{[0-9a-f-]{36}}`,
			getOnly,
			admit('blob'),
			async (c) => respond(c, await readBlob(c.var.context, c.req.param('blobId'))),
		)
		.notFound((c) => respond(c, fail('unknown_route')))
		.onError((cause, c) =>
			respond(
				c,
				Result.err(
					new CacheError({
						cause,
						code: 'unexpected',
					}),
				),
			),
		);

	return app.fetch;
}
