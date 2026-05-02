import { routeAgentRequest } from 'agents';
import { env } from 'cloudflare:workers';
import { Hono } from 'hono';
import { agentsRouter } from '~/worker/api/agents';
import { authRouter } from '~/worker/api/auth';
import { eventsRouter } from '~/worker/api/events';
import { ticketsRouter } from '~/worker/api/tickets';

export { EmployeeAgent } from '~/worker/agents/employee-agent';
export { TaskWorkflow } from '~/worker/workflows/task-workflow';

const app = new Hono<{ Bindings: Env }>();

app.route('/api/agents', agentsRouter);
app.route('/api/auth', authRouter);
app.route('/api/events', eventsRouter);
app.route('/api/tickets', ticketsRouter);

app.get('/api/health', (c) =>
	c.json({
		gateway: env.AI_GATEWAY_NAME,
		ok: true,
	}),
);

export default {
	fetch: async (request, _env, ctx) => {
		// Hand WebSocket / agent RPC calls to the agents SDK first.
		const agentResponse = await routeAgentRequest(request, _env);
		if (agentResponse) return agentResponse;
		return app.fetch(request, _env, ctx);
	},
} satisfies ExportedHandler<Env>;
