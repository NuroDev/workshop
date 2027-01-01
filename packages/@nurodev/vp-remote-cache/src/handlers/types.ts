import type { Deadline } from '#/lib/deadline.ts';
import type { Limits } from '#/lib/limits.ts';
import type { Scope } from '#/schemas/database.schema.ts';

export interface HandlerContext {
	ctx: Pick<ExecutionContext, 'waitUntil'>;
	deadline: Deadline;
	env: Pick<Cloudflare.Env, 'ARTIFACTS' | 'INDEX'>;
	limits: Limits;
	request: Request;
	scope: Scope;
}

export interface Reply {
	outcome: 'blob' | 'exact' | 'fallback' | 'stored';
	response: Response;
}
