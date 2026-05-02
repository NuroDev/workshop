/**
 * Catalog of LLM models the operator can pick for an agent. The picker in
 * the drawer reads this list; `MODEL_PRICING` in `pricing.ts` keys off the
 * same `id` strings so cost accounting stays consistent.
 *
 * Every model here is a Cloudflare Workers AI proxied Anthropic model
 * (`anthropic/...`), invoked via `env.AI.run(...)`. No external API key
 * needed — billing flows through the Cloudflare account.
 */

export interface ModelOption {
	description: string;
	id: string;
	label: string;
	provider: 'Anthropic';
}

export const AVAILABLE_MODELS: ReadonlyArray<ModelOption> = [
	{
		description:
			'Flagship. 1M context, adaptive thinking. Best for CEO / CTO. $15 / $75 per Mtok.',
		id: 'anthropic/claude-opus-4.7',
		label: 'Claude Opus 4.7',
		provider: 'Anthropic',
	},
	{
		description:
			'Previous flagship. 1M context, extended thinking. $15 / $75 per Mtok.',
		id: 'anthropic/claude-opus-4.6',
		label: 'Claude Opus 4.6',
		provider: 'Anthropic',
	},
	{
		description:
			'Balanced. Strong reasoning + agentic, good default. 200k context. $3 / $15 per Mtok.',
		id: 'anthropic/claude-sonnet-4.6',
		label: 'Claude Sonnet 4.6',
		provider: 'Anthropic',
	},
	{
		description: 'Best coding model in the lineup. 200k context. $3 / $15 per Mtok.',
		id: 'anthropic/claude-sonnet-4.5',
		label: 'Claude Sonnet 4.5',
		provider: 'Anthropic',
	},
	{
		description: 'Older Sonnet. Cheaper alternative if quality is non-critical.',
		id: 'anthropic/claude-sonnet-4',
		label: 'Claude Sonnet 4',
		provider: 'Anthropic',
	},
	{
		description:
			'Fast + cheap. Good for high-volume / low-stakes roles. $1 / $5 per Mtok.',
		id: 'anthropic/claude-haiku-4.5',
		label: 'Claude Haiku 4.5',
		provider: 'Anthropic',
	},
];

export function modelLabel(id: string): string {
	return AVAILABLE_MODELS.find((m) => m.id === id)?.label ?? id;
}
