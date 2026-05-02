import { useQuery } from '@tanstack/react-query';
import { listAgents } from '~/actions/agents.action';
import type { AgentSummary } from '~/types';

/**
 * Shared options so the route loader's `queryClient.ensureQueryData()`
 * call writes to the same cache slot the in-component `useQuery` reads
 * from. Without sharing, the canvas would still flash "Loading agents…"
 * because the loader's prefetch wouldn't seed the hook's cache key.
 */
export const agentsQueryOptions = {
	queryFn: () => listAgents() as Promise<ReadonlyArray<AgentSummary>>,
	queryKey: ['agents'] as const,
	refetchInterval: 5_000,
	staleTime: 1_000,
} as const;

export function useAgents() {
	return useQuery(agentsQueryOptions);
}
