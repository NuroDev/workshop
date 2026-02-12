import { hc } from 'hono/client';

import type { Router } from './router';

const BASE_URL = 'https://www.vlr.gg';

export const client = hc<Router>(BASE_URL);
