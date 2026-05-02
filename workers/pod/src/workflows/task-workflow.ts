import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { CEO_PERSONA, CMO_PERSONA, ENGINEER_PERSONA } from '~/agents/prompts';
import { db } from '~/db';
import { agents, ticketComments, tickets } from '~/db/schema';
import { ID_PREFIXES } from '~/lib/id-prefixes';
import { callLLM, type LLMMessage } from '~/llm/gateway';

const ROLE_FALLBACK_PERSONA: Record<string, string> = {
	ceo: CEO_PERSONA,
	cmo: CMO_PERSONA,
	engineer: ENGINEER_PERSONA,
};

export interface TaskPayload {
	agentId: string;
	ticketId: string;
}

export type TaskResult =
	| { commentId: string; status: 'awaiting_approval' }
	| { reason: string; status: 'failed' };

export class TaskWorkflow extends WorkflowEntrypoint<Env, TaskPayload> {
	override async run(
		event: WorkflowEvent<TaskPayload>,
		step: WorkflowStep,
	): Promise<TaskResult> {
		const { agentId, ticketId } = event.payload;

		try {
			return await this.runInner(step, ticketId, agentId);
		} catch (cause) {
			// Workflow failure path: leave a visible trail in the ticket thread and
			// flip the ticket out of `in_progress` so the operator isn't staring at
			// a stuck spinner. Re-throw so wrangler / observability still sees the
			// workflow as failed.
			const reason = cause instanceof Error ? cause.message : String(cause);
			await step.do('record-failure', async () => {
				await db.client.insert(ticketComments).values({
					authorId: agentId,
					authorType: 'agent',
					body: `⚠️ Task failed: ${reason}`,
					id: `${ID_PREFIXES.ticketComment}_${nanoid()}`,
					ticketId,
				});
				await db.client
					.update(tickets)
					.set({ status: 'rejected', updatedAt: new Date() })
					.where(eq(tickets.id, ticketId));
			});
			throw cause;
		}
	}

	private async runInner(
		step: WorkflowStep,
		ticketId: string,
		agentId: string,
	): Promise<TaskResult> {
		const context = await step.do('load-context', async () => {
			const ticket = await db.client
				.select()
				.from(tickets)
				.where(eq(tickets.id, ticketId))
				.get();
			const agent = await db.client
				.select()
				.from(agents)
				.where(eq(agents.id, agentId))
				.get();

			if (!ticket) throw new Error(`Ticket ${ticketId} not found`);
			if (!agent) throw new Error(`Agent ${agentId} not found`);

			return { agent, ticket };
		});

		await step.do('mark-in-progress', async () => {
			await db.client
				.update(tickets)
				.set({ status: 'in_progress', updatedAt: new Date() })
				.where(eq(tickets.id, ticketId));
		});

		const persona =
			context.agent.persona ||
			ROLE_FALLBACK_PERSONA[context.agent.role] ||
			`You are ${context.agent.name}, a ${context.agent.role}. Respond to the assigned ticket. Be concise and propose concrete next steps.`;

		const messages: ReadonlyArray<LLMMessage> = [
			{ content: persona, role: 'system' },
			{
				content: `Ticket: ${context.ticket.title}\n\n${context.ticket.body}`,
				role: 'user',
			},
		];

		const reply = await step.do(
			'plan',
			{ retries: { backoff: 'exponential', delay: '5 seconds', limit: 3 } },
			async () => {
				const result = await callLLM({
					agentId,
					messages,
					model: context.agent.model,
					ticketId,
				});
				if (result.isErr()) throw result.error;
				return result.value;
			},
		);

		const commentId = await step.do('write-comment', async () => {
			const id = `${ID_PREFIXES.ticketComment}_${nanoid()}`;
			await db.client.insert(ticketComments).values({
				authorId: agentId,
				authorType: 'agent',
				body: reply.text,
				id,
				ticketId,
			});
			return id;
		});

		await step.do('await-approval', async () => {
			await db.client
				.update(tickets)
				.set({ status: 'awaiting_approval', updatedAt: new Date() })
				.where(eq(tickets.id, ticketId));
		});

		return {
			commentId,
			status: 'awaiting_approval',
		};
	}
}
