import { createPayKit } from '@paykitjs/workers';
import { env } from 'cloudflare:workers';

import { plans } from './plans';

export const paykit = createPayKit({
	basePath: '/api/billing',
	database: env.DB,
	plans,
	provider: {
		id: 'stripe',
		kind: 'stripe',
		secretKey: env.STRIPE_SECRET_KEY,
		webhookSecret: env.STRIPE_WEBHOOK_SECRET,
	},
});
