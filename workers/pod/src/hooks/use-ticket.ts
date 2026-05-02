import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TicketDetail } from '~/types';

export interface CreateTicketInput {
	assigneeAgentId: string;
	body?: string;
	title: string;
}

export function useCreateTicket() {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (input: CreateTicketInput): Promise<{ ticketId: string }> => {
			const response = await fetch('/api/tickets', {
				body: JSON.stringify(input),
				headers: { 'content-type': 'application/json' },
				method: 'POST',
			});
			if (!response.ok) {
				const detail = await response.text().catch(() => '');
				throw new Error(`Create ticket failed (${response.status}): ${detail}`);
			}
			return (await response.json()) as { ticketId: string };
		},
		onSuccess: (_data, variables) => {
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
			void queryClient.invalidateQueries({
				queryKey: ['agent', variables.assigneeAgentId],
			});
		},
	});
}

export function useTicket(id: string) {
	return useQuery({
		queryFn: async (): Promise<TicketDetail> => {
			const response = await fetch(`/api/tickets/${id}`);
			if (!response.ok)
				throw new Error(`Failed to load ticket: ${response.status}`);
			return (await response.json()) as TicketDetail;
		},
		queryKey: ['ticket', id],
		refetchInterval: 3_000,
	});
}

export function useTicketDecision(id: string) {
	const queryClient = useQueryClient();

	return useMutation({
		mutationFn: async (decision: { kind: 'approve' | 'reject'; note?: string }) => {
			const response = await fetch(`/api/tickets/${id}/${decision.kind}`, {
				body: JSON.stringify(decision.note ? { note: decision.note } : {}),
				headers: { 'content-type': 'application/json' },
				method: 'POST',
			});
			if (!response.ok) throw new Error(`Decision failed: ${response.status}`);
			return (await response.json()) as { status: string };
		},
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: ['ticket', id] });
			void queryClient.invalidateQueries({ queryKey: ['agents'] });
		},
	});
}
