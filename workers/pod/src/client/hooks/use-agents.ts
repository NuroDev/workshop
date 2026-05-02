import { useQuery } from '@tanstack/react-query';
import type { AgentSummary } from '~/shared/types';

export function useAgents() {
	return useQuery({
		queryFn: async (): Promise<ReadonlyArray<AgentSummary>> => {
			const response = await fetch('/api/agents');
			if (response.status === 401) throw new Error('unauthenticated');
			if (!response.ok)
				throw new Error(`Failed to load agents: ${response.status}`);
			const body = (await response.json()) as {
				agents: ReadonlyArray<AgentSummary>;
			};
			return body.agents;
		},
		queryKey: ['agents'],
		refetchInterval: 5_000,
		// Don't busy-loop when the user signs out — let the sign-in gate take over.
		retry: (_failureCount, error) => error.message !== 'unauthenticated',
		staleTime: 1_000,
	});
}
