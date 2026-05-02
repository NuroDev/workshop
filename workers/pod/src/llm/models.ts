/**
 * Catalog of LLM models the operator can pick for an agent. The picker in
 * the drawer reads this list; `MODEL_PRICING` in `pricing.ts` keys off the
 * same `id` strings so cost accounting stays consistent.
 *
 * Grouped by provider for the UI. New models go here first, then in
 * `pricing.ts` if they need cost tracking.
 */

export interface ModelOption {
	description: string;
	id: string;
	label: string;
	provider: 'Anthropic' | 'Workers AI';
}

export const AVAILABLE_MODELS: ReadonlyArray<ModelOption> = [
	{
		description: 'Highest quality. Best for CEO / CTO reasoning. $15 / $75 per Mtok.',
		id: 'anthropic/claude-opus-4-7',
		label: 'Claude Opus 4.7',
		provider: 'Anthropic',
	},
	{
		description:
			'Strong reasoning at 1/5 the price. Good default for most roles. $3 / $15 per Mtok.',
		id: 'anthropic/claude-sonnet-4-6',
		label: 'Claude Sonnet 4.6',
		provider: 'Anthropic',
	},
	{
		description:
			'Fast + cheap. Best for high-volume / low-stakes roles like Support. $0.80 / $4 per Mtok.',
		id: 'anthropic/claude-haiku-4-5',
		label: 'Claude Haiku 4.5',
		provider: 'Anthropic',
	},
	{
		description:
			'Open-weights via Workers AI. Billed per neuron, no per-call cost on the audit log.',
		id: 'workers-ai/@cf/meta/llama-3.3-70b-instruct',
		label: 'Llama 3.3 70B Instruct',
		provider: 'Workers AI',
	},
];

export function modelLabel(id: string): string {
	return AVAILABLE_MODELS.find((m) => m.id === id)?.label ?? id;
}
