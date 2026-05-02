import { useQuery } from '@tanstack/react-query';
import { getAgentDetail } from '~/actions/agents.action';
import type { AgentDetail } from '~/types';

export function useAgentDetail(id: string | null) {
	return useQuery({
		enabled: id !== null,
		queryFn: async (): Promise<AgentDetail> => getAgentDetail({ data: id as string }),
		queryKey: ['agent', id],
		refetchInterval: 4_000,
	});
}
