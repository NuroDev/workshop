import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
	createAgent,
	deleteAgent,
	setAgentParent,
	updateAgent,
} from '~/actions/agents.action';
import type { AgentRoleString } from '~/types';

export function useCreateAgent() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: {
			model?: string;
			name?: string;
			parentAgentId?: string | null;
			role: AgentRoleString;
		}) => createAgent({ data: input }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
		},
	});
}

export function useDeleteAgent() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (id: string) => deleteAgent({ data: id }),
		onSuccess: (_data, id) => {
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
			void queryClient.invalidateQueries({ queryKey: ['agent', id] });
		},
	});
}

export function useUpdateAgent() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: {
			id: string;
			model?: string;
			name?: string;
			persona?: string;
		}) => updateAgent({ data: input }),
		onSuccess: (_data, input) => {
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
			void queryClient.invalidateQueries({ queryKey: ['agent', input.id] });
		},
	});
}

export function useSetAgentParent() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async (input: { childId: string; parentId: string | null }) =>
			setAgentParent({ data: input }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
		},
	});
}
