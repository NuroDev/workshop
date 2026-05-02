/**
 * Per-million-token pricing in USD cents, per model.
 *
 * Anthropic public list price as of 2026-05; bump when a model is repriced.
 * Workers AI is billed per neuron rather than per token; we treat it as
 * effectively-free for budget accounting and surface real consumption via
 * the AI Gateway dashboard instead of trying to model neurons here.
 */
export interface ModelPricing {
	inputCentsPerMillion: number;
	outputCentsPerMillion: number;
}

export const MODEL_PRICING: Record<string, ModelPricing> = {
	'anthropic/claude-haiku-4-5': {
		inputCentsPerMillion: 80,
		outputCentsPerMillion: 400,
	},
	'anthropic/claude-opus-4-7': {
		inputCentsPerMillion: 1500,
		outputCentsPerMillion: 7500,
	},
	'anthropic/claude-sonnet-4-6': {
		inputCentsPerMillion: 300,
		outputCentsPerMillion: 1500,
	},
	// Workers AI: not modelled per-token; accounted as 0 cents.
	'workers-ai/@cf/meta/llama-3.3-70b-instruct': {
		inputCentsPerMillion: 0,
		outputCentsPerMillion: 0,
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
