import { useQuery } from '@tanstack/react-query';
import type { AgentDetail } from '~/shared/types';

export function useAgentDetail(id: string | null) {
	return useQuery({
		enabled: id !== null,
		queryFn: async (): Promise<AgentDetail> => {
			const response = await fetch(`/api/agents/${id}`);
			if (!response.ok) throw new Error(`Failed to load agent: ${response.status}`);
			return (await response.json()) as AgentDetail;
		},
		queryKey: ['agent', id],
		refetchInterval: 4_000,
	});
}
