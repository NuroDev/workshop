import fetchHandler from '@tanstack/react-start/server-entry';
import { routeAgentRequest } from 'agents';
import { env } from 'cloudflare:workers';

export { EmployeeAgent } from '~/agents/employee-agent';
export { TaskWorkflow } from '~/workflows/task-workflow';

export default {
	fetch: async (request) => {
		// Hand WebSocket / agent RPC calls to the agents SDK first; everything
		// else flows into the TanStack Start handler.
		const agentResponse = await routeAgentRequest(request, env);
		if (agentResponse) return agentResponse;
		return fetchHandler.fetch(request);
	},
} satisfies ExportedHandler<Env>;
