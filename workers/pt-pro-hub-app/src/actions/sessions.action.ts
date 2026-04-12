import type { TrainingSession } from '@pt-pro-hub/database/types';
import { createServerFn } from '@tanstack/react-start';
import { apiClient } from '~/lib/api';

export const listSessions = createServerFn({ method: 'GET' })
	.inputValidator(
		(input: {
			clientId?: string;
			cursor?: string;
			from?: string;
			limit?: number;
			status?: string;
			to?: string;
		}) => input,
	)
	.handler(async ({ data }) => {
		const params = new URLSearchParams();
		if (data.cursor) params.set('cursor', data.cursor);
		if (data.limit) params.set('limit', String(data.limit));
		if (data.status) params.set('status', data.status);
		if (data.clientId) params.set('clientId', data.clientId);
		if (data.from) params.set('from', data.from);
		if (data.to) params.set('to', data.to);

		const query = params.toString();
		return apiClient<Array<TrainingSession>>(`/sessions${query ? `?${query}` : ''}`);
	});

export const getSessionById = createServerFn({ method: 'GET' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) => apiClient<TrainingSession>(`/sessions/${id}`));

export const createSession = createServerFn({ method: 'POST' })
	.inputValidator(
		(input: {
			clientId: string;
			duration: number;
			location?: string;
			scheduledAt: string;
			title: string;
			type?: string;
		}) => input,
	)
	.handler(async ({ data }) =>
		apiClient<TrainingSession>('/sessions', {
			body: data,
			method: 'POST',
		}),
	);

export const updateSession = createServerFn({ method: 'POST' })
	.inputValidator((input: { data: Record<string, unknown>; id: string }) => input)
	.handler(async ({ data: { data, id } }) =>
		apiClient<TrainingSession>(`/sessions/${id}`, {
			body: data,
			method: 'PATCH',
		}),
	);
