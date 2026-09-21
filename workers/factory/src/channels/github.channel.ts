import { createGitHubChannel } from '@flue/github';
import { env } from 'cloudflare:workers';
import * as v from 'valibot';

import { getObjectName } from '../contracts';
import { getBotLogin } from '../github';
import { WebhookHeadersSchema, WebhookSchema } from '../schemas/webhook';
import { parseEvent } from '../webhook';

export const channel = createGitHubChannel<{ Bindings: Env }>({
	bodyLimit: 1_000_000,
	webhook: async ({ c, delivery }) => {
		if (!['issues', 'issue_comment', 'pull_request'].includes(delivery.name)) {
			return c.text('Ignored', 202);
		}

		const headers = v.safeParse(WebhookHeadersSchema, {
			'x-github-delivery': delivery.deliveryId,
			'x-github-event': delivery.name,
		});
		const payload = v.safeParse(WebhookSchema, delivery.payload);
		if (!headers.success || !payload.success) return c.text('Invalid payload', 400);

		const event = parseEvent(payload.output, {
			botLogin: delivery.name === 'issue_comment' ? await getBotLogin() : '',
			delivery: delivery.deliveryId,
			event: delivery.name,
			origin: new URL(c.req.url).origin,
		});
		if (!event) return c.text('Ignored', 202);

		await c.env.FLUE_FACTORY_AGENT.getByName(getObjectName(event)).ingest(event);

		return c.text('Accepted', 202);
	},
	webhookSecret: env.GITHUB_WEBHOOK_SECRET,
});
