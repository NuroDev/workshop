import Anthropic from '@anthropic-ai/sdk';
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

export class UnknownProviderError extends TaggedError('UnknownProvider')<{
	message: string;
	model: string;
}>() {
	constructor(model: string) {
		super({
			message: `Model ${model} is not in a known provider/model format ('provider/model')`,
			model,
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
	/** Provider-prefixed model id, e.g. `anthropic/claude-opus-4-7`. */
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

export type LLMError = BudgetExceededError | LLMCallError | UnknownProviderError;

/**
 * Run an LLM call against the configured provider, routed through Cloudflare
 * AI Gateway. Enforces the agent's monthly budget pre-call and writes an
 * `audit_log` row + increments the spent counter on success. Never throws —
 * every failure mode lands in the returned `Result`.
 */
export async function callLLM(opts: CallLLMOptions): Promise<Result<LLMReply, LLMError>> {
	const budget = await checkBudget(opts.agentId);
	if (budget.isErr()) return Result.err(budget.error);

	const split = opts.model.indexOf('/');
	if (split <= 0) return Result.err(new UnknownProviderError(opts.model));

	const provider = opts.model.slice(0, split);
	const modelId = opts.model.slice(split + 1);

	if (provider === 'anthropic') {
		return callAnthropic(opts, modelId);
	}
	if (provider === 'workers-ai') {
		return callWorkersAI(opts, modelId);
	}
	return Result.err(new UnknownProviderError(opts.model));
}

async function callAnthropic(
	opts: CallLLMOptions,
	modelId: string,
): Promise<Result<LLMReply, LLMError>> {
	const systemMessages = opts.messages
		.filter((m) => m.role === 'system')
		.map((m) => m.content);
	const turns = opts.messages
		.filter((m) => m.role !== 'system')
		.map((m) => ({
			content: m.content,
			role: m.role as 'user' | 'assistant',
		}));

	// `env.AI.gateway(name).getUrl(provider)` returns the account-scoped
	// gateway URL — no CF_ACCOUNT_ID env var needed because the AI binding
	// already knows the account it's bound to. If the gateway slug doesn't
	// exist (operator hasn't created it in the dashboard), fall back to
	// hitting Anthropic directly so the agent still works — we lose the
	// gateway dashboard's per-call cost view, but our local audit_log still
	// captures everything.
	let baseURL: string | undefined;
	if (env.AI_GATEWAY_NAME) {
		try {
			baseURL = await env.AI.gateway(env.AI_GATEWAY_NAME).getUrl('anthropic');
		} catch (cause) {
			console.warn(
				`AI Gateway "${env.AI_GATEWAY_NAME}" not reachable; falling back to direct Anthropic API. Error: ${cause instanceof Error ? cause.message : String(cause)}`,
			);
		}
	}
	const client = new Anthropic({
		apiKey: env.ANTHROPIC_API_KEY,
		...(baseURL ? { baseURL } : {}),
	});

	try {
		const response = await client.messages.create({
			max_tokens: opts.maxTokens ?? 1024,
			messages: turns,
			model: modelId,
			...(systemMessages.length > 0 ? { system: systemMessages.join('\n\n') } : {}),
		});

		const text = response.content
			.filter((block) => block.type === 'text')
			.map((block) => block.text)
			.join('');

		const tokensIn = response.usage.input_tokens;
		const tokensOut = response.usage.output_tokens;

		const costCents = await recordLLMCall({
			agentId: opts.agentId,
			model: opts.model,
			payload: { messageCount: opts.messages.length, modelId },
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

async function callWorkersAI(
	opts: CallLLMOptions,
	modelId: string,
): Promise<Result<LLMReply, LLMError>> {
	try {
		// Workers AI accepts a chat-style payload with role/content turns.
		const response = (await env.AI.run(
			modelId as keyof AiModels,
			{
				messages: opts.messages.map((m) => ({
					content: m.content,
					role: m.role,
				})),
			},
			{ gateway: { id: env.AI_GATEWAY_NAME } },
		)) as {
			response?: string;
			usage?: { prompt_tokens?: number; completion_tokens?: number };
		};

		const text = response.response ?? '';
		const tokensIn = response.usage?.prompt_tokens ?? 0;
		const tokensOut = response.usage?.completion_tokens ?? 0;

		const costCents = await recordLLMCall({
			agentId: opts.agentId,
			model: opts.model,
			payload: { messageCount: opts.messages.length, modelId },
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

/**
 * Convenience type alias matching `env.AI.run`'s allowed model union.
 * Imported here so we can cast a string into the union without spreading
 * `as any` through the gateway code.
 */
type AiModels = Parameters<Ai['run']>[0] extends infer U
	? U extends string
		? Record<U, unknown>
		: never
	: never;
