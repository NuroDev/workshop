import { Result, TaggedError } from 'better-result';
import { env } from 'cloudflare:workers';

import { BudgetExceededError, checkBudget, recordLLMCall } from './budget';

export class LLMCallError extends TaggedError('LLMCallError')<{
	cause: unknown;
	message: string;
	model: string;
}>() {
	constructor(args: { cause: unknown; model: string }) {
		const causeMessage =
			args.cause instanceof Error ? args.cause.message : String(args.cause);
		super({
			cause: args.cause,
			message: `LLM call to ${args.model} failed: ${causeMessage}`,
			model: args.model,
		});
	}
}

export interface LLMMessage {
	content: string;
	role: 'system' | 'user' | 'assistant';
}

export interface CallLLMOptions {
	agentId: string;
	maxTokens?: number;
	messages: ReadonlyArray<LLMMessage>;
	/** Workers-AI-prefixed model id, e.g. `anthropic/claude-opus-4.7`. */
	model: string;
	ticketId?: string;
}

export interface LLMReply {
	costCents: number;
	model: string;
	text: string;
	tokensIn: number;
	tokensOut: number;
}

export type LLMError = BudgetExceededError | LLMCallError;

interface AnthropicResponse {
	content?: Array<{ text?: string; type: string }>;
	usage?: { input_tokens?: number; output_tokens?: number };
}

/**
 * Run an LLM call through Cloudflare Workers AI. All currently-supported
 * models (see `models.ts`) are Anthropic models proxied by Workers AI, so
 * this funnels through `env.AI.run(...)` and lets the AI Gateway slug do
 * cost/observability if it's been configured.
 *
 * Enforces the agent's monthly budget pre-call and writes an `audit_log`
 * row + increments the spent counter on success. Never throws — every
 * failure mode lands in the returned `Result`.
 */
export async function callLLM(opts: CallLLMOptions): Promise<Result<LLMReply, LLMError>> {
	const budget = await checkBudget(opts.agentId);
	if (budget.isErr()) return Result.err(budget.error);

	// Workers AI's Anthropic proxy mirrors the native Anthropic Messages API
	// — system as a top-level field, the rest as `messages` turns.
	const systemContent = opts.messages
		.filter((m) => m.role === 'system')
		.map((m) => m.content)
		.join('\n\n');
	const turns = opts.messages
		.filter((m) => m.role !== 'system')
		.map((m) => ({
			content: m.content,
			role: m.role as 'user' | 'assistant',
		}));

	const gatewayOptions = env.AI_GATEWAY_NAME
		? { gateway: { id: env.AI_GATEWAY_NAME } }
		: undefined;

	try {
		const response = (await env.AI.run(
			opts.model as Parameters<Ai['run']>[0],
			{
				max_tokens: opts.maxTokens ?? 1024,
				messages: turns,
				...(systemContent ? { system: systemContent } : {}),
			},
			gatewayOptions,
		)) as AnthropicResponse;

		const text =
			response.content
				?.filter((block) => block.type === 'text')
				.map((block) => block.text ?? '')
				.join('') ?? '';
		const tokensIn = response.usage?.input_tokens ?? 0;
		const tokensOut = response.usage?.output_tokens ?? 0;

		const costCents = await recordLLMCall({
			agentId: opts.agentId,
			model: opts.model,
			payload: { messageCount: opts.messages.length },
			...(opts.ticketId ? { ticketId: opts.ticketId } : {}),
			tokensIn,
			tokensOut,
		});

		return Result.ok({
			costCents,
			model: opts.model,
			text,
			tokensIn,
			tokensOut,
		});
	} catch (cause) {
		return Result.err(new LLMCallError({ cause, model: opts.model }));
	}
}
