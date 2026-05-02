import { and, gt, inArray } from 'drizzle-orm';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { db } from '~/worker/db';
import { auditLog } from '~/worker/db/schema';
import { requireOperator } from '~/worker/lib/auth/middleware';

const POLL_INTERVAL_MS = 1_500;
const MAX_LIFETIME_MS = 5 * 60_000;

/**
 * Inter-agent and operator-facing actions worth animating on the canvas.
 * Skips `llm_call` (per-agent only — node status dot handles that) and
 * `tool_call` (also intra-agent for now).
 */
const PULSE_ACTIONS = ['delegate', 'approval_request'] as const;

interface PulsePayload {
	from: string;
	id: string;
	kind: 'delegate' | 'approval_request';
	timestamp: number;
	to: string | null;
}

export const eventsRouter = new Hono<{ Bindings: Env }>();

eventsRouter.use('*', requireOperator);

eventsRouter.get('/', async (c) =>
	streamSSE(c, async (stream) => {
		const startedAt = Date.now();
		// Start the cursor at "now" — we only want pulses created during this
		// session, not a backlog replay every time the page reconnects.
		let cursor = new Date(startedAt);

		await stream.writeSSE({
			data: JSON.stringify({ at: startedAt }),
			event: 'hello',
		});

		while (Date.now() - startedAt < MAX_LIFETIME_MS) {
			if (stream.aborted) return;

			const rows = await db.client
				.select({
					action: auditLog.action,
					agentId: auditLog.agentId,
					createdAt: auditLog.createdAt,
					id: auditLog.id,
					payloadJson: auditLog.payloadJson,
				})
				.from(auditLog)
				.where(
					and(
						gt(auditLog.createdAt, cursor),
						inArray(auditLog.action, PULSE_ACTIONS as never),
					),
				)
				.orderBy(auditLog.createdAt)
				.limit(50)
				.all();

			for (const row of rows) {
				const targetAgentId = readTargetAgentId(row.payloadJson);
				const pulse: PulsePayload = {
					from: row.agentId,
					id: row.id,
					kind: row.action as PulsePayload['kind'],
					timestamp: row.createdAt.getTime(),
					to: targetAgentId,
				};
				await stream.writeSSE({
					data: JSON.stringify(pulse),
					event: 'pulse',
				});
				cursor = row.createdAt;
			}

			await stream.sleep(POLL_INTERVAL_MS);
		}
	}),
);

function readTargetAgentId(json: string): string | null {
	try {
		const parsed = JSON.parse(json) as { targetAgentId?: unknown };
		return typeof parsed.targetAgentId === 'string' ? parsed.targetAgentId : null;
	} catch {
		return null;
	}
}
