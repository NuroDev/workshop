import { createFileRoute } from '@tanstack/react-router';
import { and, gt, inArray } from 'drizzle-orm';
import { db } from '~/db';
import { auditLog } from '~/db/schema';
import { requireOperator } from '~/lib/auth/require-operator';

const POLL_INTERVAL_MS = 1_500;
const MAX_LIFETIME_MS = 5 * 60_000;

const PULSE_ACTIONS = ['delegate', 'approval_request'] as const;

interface PulsePayload {
	from: string;
	id: string;
	kind: 'delegate' | 'approval_request';
	timestamp: number;
	to: string | null;
}

function readTargetAgentId(json: string): string | null {
	try {
		const parsed = JSON.parse(json) as { targetAgentId?: unknown };
		return typeof parsed.targetAgentId === 'string' ? parsed.targetAgentId : null;
	} catch {
		return null;
	}
}

function pulseEvent(pulse: PulsePayload): string {
	return `event: pulse\ndata: ${JSON.stringify(pulse)}\n\n`;
}

export const Route = createFileRoute('/api/events')({
	server: {
		handlers: {
			GET: async () => {
				const auth = await requireOperator();
				if (!auth.ok) return auth.response;

				const startedAt = Date.now();
				let cursor = new Date(startedAt);

				const stream = new ReadableStream({
					async start(controller) {
						const encoder = new TextEncoder();
						controller.enqueue(
							encoder.encode(
								`event: hello\ndata: ${JSON.stringify({ at: startedAt })}\n\n`,
							),
						);

						try {
							while (Date.now() - startedAt < MAX_LIFETIME_MS) {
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
											inArray(
												auditLog.action,
												PULSE_ACTIONS as never,
											),
										),
									)
									.orderBy(auditLog.createdAt)
									.limit(50)
									.all();

								for (const row of rows) {
									const pulse: PulsePayload = {
										from: row.agentId,
										id: row.id,
										kind: row.action as PulsePayload['kind'],
										timestamp: row.createdAt.getTime(),
										to: readTargetAgentId(row.payloadJson),
									};
									controller.enqueue(encoder.encode(pulseEvent(pulse)));
									cursor = row.createdAt;
								}

								await new Promise((resolve) =>
									setTimeout(resolve, POLL_INTERVAL_MS),
								);
							}
						} finally {
							controller.close();
						}
					},
				});

				return new Response(stream, {
					headers: {
						'cache-control': 'no-cache',
						'content-type': 'text/event-stream',
					},
				});
			},
		},
	},
});
