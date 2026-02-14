import type { Hook } from '@hono/zod-openapi';
import { z } from 'zod';

import type { Context, ErrorResponse } from '~/types';

export const defaultHook: Hook<unknown, Context, string, unknown> = (result, c) => {
	if (!result.success)
		return c.json<ErrorResponse>(
			{
				data: null,
				error: {
					message: z.prettifyError(result.error),
				},
			},
			400,
		);
};
