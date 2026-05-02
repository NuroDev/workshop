/**
 * Per-million-token pricing in USD cents, per model. Keyed off the same
 * ids as `AVAILABLE_MODELS` in `models.ts`.
 *
 * Cloudflare Workers AI proxies Anthropic at Anthropic's published list
 * price (billed through the Cloudflare account). Bump these when a model
 * is repriced.
 */
export interface ModelPricing {
	inputCentsPerMillion: number;
	outputCentsPerMillion: number;
}

export const MODEL_PRICING: Record<string, ModelPricing> = {
	'anthropic/claude-haiku-4.5': {
		inputCentsPerMillion: 100,
		outputCentsPerMillion: 500,
	},
	'anthropic/claude-opus-4.6': {
		inputCentsPerMillion: 1500,
		outputCentsPerMillion: 7500,
	},
	'anthropic/claude-opus-4.7': {
		inputCentsPerMillion: 1500,
		outputCentsPerMillion: 7500,
	},
	'anthropic/claude-sonnet-4': {
		inputCentsPerMillion: 300,
		outputCentsPerMillion: 1500,
	},
	'anthropic/claude-sonnet-4.5': {
		inputCentsPerMillion: 300,
		outputCentsPerMillion: 1500,
	},
	'anthropic/claude-sonnet-4.6': {
		inputCentsPerMillion: 300,
		outputCentsPerMillion: 1500,
	},
};

export function calculateCostCents(
	model: string,
	tokensIn: number,
	tokensOut: number,
): number {
	const pricing = MODEL_PRICING[model];
	if (!pricing) return 0;

	const cents =
		(tokensIn * pricing.inputCentsPerMillion +
			tokensOut * pricing.outputCentsPerMillion) /
		1_000_000;

	return Math.ceil(cents);
}
