import type { Workout } from '@pt-pro-hub/database/types';
import { createServerFn } from '@tanstack/react-start';
import { apiClient } from '~/lib/api';

export const listWorkouts = createServerFn({ method: 'GET' })
	.inputValidator(
		(input: {
			cursor?: string;
			isTemplate?: boolean;
			limit?: number;
			type?: string;
		}) => input,
	)
	.handler(async ({ data }) => {
		const params = new URLSearchParams();
		if (data.cursor) params.set('cursor', data.cursor);
		if (data.limit) params.set('limit', String(data.limit));
		if (data.type) params.set('type', data.type);
		if (data.isTemplate !== undefined)
			params.set('isTemplate', String(data.isTemplate));

		const query = params.toString();
		return apiClient<Array<Workout>>(`/workouts${query ? `?${query}` : ''}`);
	});

export const getWorkout = createServerFn({ method: 'GET' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) => apiClient<Workout>(`/workouts/${id}`));

export const createWorkout = createServerFn({ method: 'POST' })
	.inputValidator((input: Record<string, unknown>) => input)
	.handler(async ({ data }) =>
		apiClient<Workout>('/workouts', {
			body: data,
			method: 'POST',
		}),
	);

export const duplicateWorkout = createServerFn({ method: 'POST' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) =>
		apiClient<Workout>(`/workouts/${id}/duplicate`, {
			method: 'POST',
		}),
	);
