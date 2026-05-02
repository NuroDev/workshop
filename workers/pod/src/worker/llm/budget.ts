import { Result, TaggedError } from 'better-result';
import { eq, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '~/worker/db';
import { auditLog, budgets } from '~/worker/db/schema';
import { ID_PREFIXES } from '~/worker/lib/id-prefixes';

import { calculateCostCents } from './pricing';

async function logBudgetBlock(
	agentId: string,
	limitCents: number,
	spentCents: number,
): Promise<void> {
	await db.client.insert(auditLog).values({
		action: 'budget_blocked',
		agentId,
		costCents: 0,
		id: `${ID_PREFIXES.auditLog}_${nanoid()}`,
		model: null,
		payloadJson: JSON.stringify({ limitCents, spentCents }),
		ticketId: null,
		tokensIn: 0,
		tokensOut: 0,
	});
}

export class BudgetExceededError extends TaggedError('BudgetExceeded')<{
	agentId: string;
	limitCents: number;
	message: string;
	spentCents: number;
}>() {
	constructor(args: { agentId: string; limitCents: number; spentCents: number }) {
		super({
			...args,
			message: `Agent ${args.agentId} is over budget: ${args.spentCents}¢ spent of ${args.limitCents}¢ cap`,
		});
	}
}

/**
 * Resolves to `Ok` if the agent is under its monthly cap (or has no cap
 * configured), `Err` otherwise. A missing row is treated as "unlimited" so
 * dev iteration doesn't require seeding a budget for every agent up front.
 */
export async function checkBudget(
	agentId: string,
): Promise<Result<void, BudgetExceededError>> {
	const row = await db.client
		.select({
			limit: budgets.monthlyLimitCents,
			spent: budgets.currentPeriodSpentCents,
		})
		.from(budgets)
		.where(eq(budgets.agentId, agentId))
		.get();

	if (!row) return Result.ok();
	if (row.spent < row.limit) return Result.ok();

	await logBudgetBlock(agentId, row.limit, row.spent);

	return Result.err(
		new BudgetExceededError({
			agentId,
			limitCents: row.limit,
			spentCents: row.spent,
		}),
	);
}

interface RecordLLMCallOptions {
	agentId: string;
	model: string;
	payload: Record<string, unknown>;
	ticketId?: string;
	tokensIn: number;
	tokensOut: number;
}

/**
 * Atomically writes an `audit_log` entry and increments the agent's spent
 * counter. Returns the cost in cents so callers can surface it (e.g.
 * setState the agent's `budgetUsedCents`).
 */
export async function recordLLMCall(opts: RecordLLMCallOptions): Promise<number> {
	const costCents = calculateCostCents(opts.model, opts.tokensIn, opts.tokensOut);

	await db.client.batch([
		db.client.insert(auditLog).values({
			action: 'llm_call',
			agentId: opts.agentId,
			costCents,
			id: `${ID_PREFIXES.auditLog}_${nanoid()}`,
			model: opts.model,
			payloadJson: JSON.stringify(opts.payload),
			ticketId: opts.ticketId ?? null,
			tokensIn: opts.tokensIn,
			tokensOut: opts.tokensOut,
		}),
		db.client
			.update(budgets)
			.set({
				currentPeriodSpentCents: sql`${budgets.currentPeriodSpentCents} + ${costCents}`,
			})
			.where(eq(budgets.agentId, opts.agentId)),
	]);

	return costCents;
}
