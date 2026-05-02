import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { authRouter } from '~/worker/api/auth';

export { EmployeeAgent } from '~/worker/agents/employee-agent';
export { TaskWorkflow } from '~/worker/workflows/task-workflow';

const app = new Hono<{ Bindings: Env }>();

app.route('/api/auth', authRouter);

app.get('/api/health', (c) =>
	c.json({
		gateway: env.AI_GATEWAY_NAME,
		ok: true,
	}),
);

export default {
	fetch: (request, _env, ctx) => app.fetch(request, _env, ctx),
} satisfies ExportedHandler<Env>;
