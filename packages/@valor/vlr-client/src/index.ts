import { hc } from 'hono/client';

import { BASE_URL, DEFAULT_HEADERS } from './constants';
import type { Router } from './router';

export const client = hc<Router>(BASE_URL, {
	headers: DEFAULT_HEADERS,
});
