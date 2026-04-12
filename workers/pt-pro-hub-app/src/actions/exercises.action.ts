import type { Exercise } from '@pt-pro-hub/database/types';
import { createServerFn } from '@tanstack/react-start';
import { apiClient } from '~/lib/api';

export const listExercises = createServerFn({ method: 'GET' })
	.inputValidator(
		(input: {
			category?: string;
			cursor?: string;
			limit?: number;
			muscleGroup?: string;
			search?: string;
		}) => input,
	)
	.handler(async ({ data }) => {
		const params = new URLSearchParams();
		if (data.cursor) params.set('cursor', data.cursor);
		if (data.limit) params.set('limit', String(data.limit));
		if (data.category) params.set('category', data.category);
		if (data.muscleGroup) params.set('muscleGroup', data.muscleGroup);
		if (data.search) params.set('search', data.search);

		const query = params.toString();
		return apiClient<Array<Exercise>>(`/exercises${query ? `?${query}` : ''}`);
	});

export const getExercise = createServerFn({ method: 'GET' })
	.inputValidator((id: string) => id)
	.handler(async ({ data: id }) => apiClient<Exercise>(`/exercises/${id}`));

export const createExercise = createServerFn({ method: 'POST' })
	.inputValidator(
		(input: {
			category: string;
			description?: string;
			difficulty?: string;
			name: string;
			primaryMuscleGroup?: string;
		}) => input,
	)
	.handler(async ({ data }) =>
		apiClient<Exercise>('/exercises', {
			body: data,
			method: 'POST',
		}),
	);
