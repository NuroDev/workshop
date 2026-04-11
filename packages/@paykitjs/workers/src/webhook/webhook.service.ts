import { and, eq } from 'drizzle-orm';
import type { PayKitContext } from '~/core/context';
import { PayKitError } from '~/core/errors';
import { generateId } from '~/core/utils';
import { webhookEvent } from '~/database/schema';
import { applyInvoiceWebhookAction } from '~/invoice/invoice.service';
import { applySubscriptionWebhookAction } from '~/subscription/subscription.service';
import type { NormalizedWebhookEvent } from '~/types/events';

// --- Webhook event tracking ---

async function beginWebhookEvent(
	ctx: PayKitContext,
	input: {
		payload: Record<string, unknown>;
		providerEventId: string;
		type: string;
	},
): Promise<{ id: string; shouldProcess: boolean }> {
	const id = generateId();
	const now = new Date();

	// Use INSERT OR IGNORE (via ON CONFLICT DO NOTHING) for deduplication
	const result = await ctx.database
		.insert(webhookEvent)
		.values({
			id,
			payload: input.payload,
			providerEventId: input.providerEventId,
			providerId: ctx.provider.id,
			receivedAt: now,
			status: 'processing',
			type: input.type,
		})
		.onConflictDoNothing({
			target: [webhookEvent.providerId, webhookEvent.providerEventId],
		})
		.returning({ id: webhookEvent.id });

	if (result.length === 0) {
		// Duplicate event — check if it should be retried (stalled for >5 minutes)
		const existing = await ctx.database.query.webhookEvent.findFirst({
			where: and(
				eq(webhookEvent.providerId, ctx.provider.id),
				eq(webhookEvent.providerEventId, input.providerEventId),
			),
		});

		if (
			existing &&
			(existing.status === 'failed' || existing.status === 'processing')
		) {
			const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
			if (existing.receivedAt < fiveMinutesAgo) {
				// Stalled — allow retry
				await ctx.database
					.update(webhookEvent)
					.set({
						receivedAt: now,
						status: 'processing',
					})
					.where(eq(webhookEvent.id, existing.id));
				return { id: existing.id, shouldProcess: true };
			}
		}

		return { id: '', shouldProcess: false };
	}

	return { id: result[0]!.id, shouldProcess: true };
}

async function finishWebhookEvent(
	ctx: PayKitContext,
	input: {
		error?: string;
		id: string;
		status: 'failed' | 'processed';
	},
): Promise<void> {
	await ctx.database
		.update(webhookEvent)
		.set({
			error: input.error ?? null,
			processedAt: new Date(),
			status: input.status,
		})
		.where(eq(webhookEvent.id, input.id));
}

// --- Webhook event processing ---

async function processWebhookEvent(
	ctx: PayKitContext,
	event: NormalizedWebhookEvent,
	eventId: string,
): Promise<void> {
	const { id: webhookId, shouldProcess } = await beginWebhookEvent(ctx, {
		payload: event.raw,
		providerEventId: eventId,
		type: event.action,
	});

	if (!shouldProcess) {
		ctx.logger.debug('Skipping duplicate webhook event', {
			eventId,
			type: event.action,
		});
		return;
	}

	try {
		await processAction(ctx, event);
		await finishWebhookEvent(ctx, { id: webhookId, status: 'processed' });
	} catch (error) {
		const errorMessage = error instanceof Error ? error.message : String(error);
		ctx.logger.error('Webhook event processing failed', {
			error: errorMessage,
			eventId,
			type: event.action,
		});
		await finishWebhookEvent(ctx, {
			error: errorMessage,
			id: webhookId,
			status: 'failed',
		});
		throw error;
	}
}

async function processAction(
	ctx: PayKitContext,
	event: NormalizedWebhookEvent,
): Promise<void> {
	switch (event.action) {
		case 'subscription.created':
		case 'subscription.updated':
		case 'subscription.canceled':
		case 'subscription.deleted': {
			if (!event.subscription) break;
			await applySubscriptionWebhookAction(ctx, {
				data: {
					providerCustomerId:
						(event.raw as Record<string, string>).providerCustomerId ?? '',
					subscription: event.subscription,
				},
				type: event.action,
			});
			break;
		}

		case 'subscription.renewed': {
			if (!event.invoice) break;
			await applyInvoiceWebhookAction(ctx, {
				data: {
					invoice: event.invoice,
					providerCustomerId:
						(event.raw as Record<string, string>).providerCustomerId ?? '',
					providerSubscriptionId: event.subscription?.providerSubscriptionId,
				},
				type: event.action,
			});
			break;
		}

		case 'subscription.payment_failed': {
			ctx.logger.warn('Subscription payment failed', {
				providerEventId: event.providerEventId,
			});
			break;
		}

		default:
			ctx.logger.debug('Unhandled webhook action', {
				action: event.action,
			});
	}
}

// --- Public API ---

export async function handleWebhook(
	ctx: PayKitContext,
	input: {
		body: string;
		headers: Record<string, string>;
		providerId: string;
	},
): Promise<void> {
	if (input.providerId !== ctx.provider.id) {
		throw new PayKitError('WEBHOOK_ERROR', `Unknown provider "${input.providerId}"`);
	}

	const events = await ctx.stripe.handleWebhook({
		body: input.body,
		headers: input.headers,
	});

	for (const event of events) {
		const eventId = `${ctx.provider.id}:${event.providerEventId}`;
		await processWebhookEvent(ctx, event, eventId);
	}
}
