import type { Client } from '@pt-pro-hub/database/types';
import { createServerFn } from '@tanstack/react-start';
import { apiClient } from '~/lib/api';

export const listClients = createServerFn({ method: 'GET' })
	.inputValidator(
		(input: { cursor?: string; limit?: number; status?: string }) => input,
	)
	.handler(async ({ data }) => {
		const params = new URLSearchParams();
		if (data.cursor) params.set('cursor', data.cursor);
		if (data.limit) params.set('limit', String(data.limit));
		if (data.status) params.set('status', data.status);

		const query = params.toString();
		const path = `/clients${query ? `?${query}` : ''}`;

		return apiClient<Array<Client>>(path);
	});

export const getClient = createServerFn({ method: 'GET' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) => apiClient<Client>(`/clients/${id}`));

export const createClient = createServerFn({ method: 'POST' })
	.inputValidator(
		(input: {
			dateOfBirth?: string;
			email?: string;
			firstName: string;
			lastName: string;
			phone?: string;
		}) => input,
	)
	.handler(async ({ data }) =>
		apiClient<Client>('/clients', {
			body: data,
			method: 'POST',
		}),
	);

export const updateClient = createServerFn({ method: 'POST' })
	.inputValidator((input: { data: Record<string, unknown>; id: string }) => input)
	.handler(async ({ data: { data, id } }) =>
		apiClient<Client>(`/clients/${id}`, {
			body: data,
			method: 'PATCH',
		}),
	);

export const archiveClient = createServerFn({ method: 'POST' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) =>
		apiClient<null>(`/clients/${id}`, {
			method: 'DELETE',
		}),
	);
