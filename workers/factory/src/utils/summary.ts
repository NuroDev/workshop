import type { FactoryState } from '../contracts';

/** Stable marker is always matched together with the configured bot author. */
export const SUMMARY_MARKER = '<!-- software-factory:summary:v1 -->';

/** Model output is plain text: no forged details, install commands, or mentions. */
export function escapeText(value: string): string {
	return value
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('@', '@\u200b')
		.replace(/[\\`*_{}[\]()#+.!|~-]/g, '\\$&');
}

/** Render all factory output into one deterministic GitHub comment. */
export function renderSummary(state: FactoryState, botLogin: string): string {
	const parts = [
		SUMMARY_MARKER,
		'## Software factory',
		'',
		escapeText(state.message ?? 'Waiting for triage.'),
	];
	if (state.classification) {
		const result = state.classification;
		parts.push(
			'',
			`**Actionability:** ${result.actionability}`,
			`**Can be ignored:** ${result.ignore ? 'yes' : 'no'} (advisory only)`,
			`**Issue Type:** ${result.type}`,
			`**Labels:** ${result.labels.map((label) => `${escapeText(label.name)} (${label.confidence})`).join(', ') || 'none'}`,
			`**Reproduction needed:** ${result.needsReproduction ? 'yes' : 'no'}`,
			'',
			'<details>',
			'<summary>Issue summary and reasoning</summary>',
			'',
			escapeText(result.summary),
			'',
			escapeText(result.reason),
			'',
			...result.labels.flatMap((label) => [
				'',
				`- ${escapeText(label.name)} (${label.confidence}): ${escapeText(label.evidence)}`,
			]),
			'</details>',
		);
	}
	if (state.reproduction) {
		parts.push(
			'',
			'<details>',
			'<summary>Reproduction evidence</summary>',
			'',
			`**Result:** ${state.reproduction.status}`,
			`**Approved by:** ${escapeText(state.reproduction.approvedBy)}`,
			'',
			escapeText(state.reproduction.evidence),
		);
		const artifact = state.reproduction.artifact;
		if (artifact)
			parts.push(
				'',
				Date.now() >= artifact.expiresAt
					? 'Reproduction download expired.'
					: `[Download reproduction](${artifact.url}) (expires ${new Date(artifact.expiresAt).toISOString()}). Anyone with this link can download it.`,
			);
		parts.push('', '</details>');
	}

	if (state.preview) {
		parts.push(
			'',
			`**Fix preview:** ${state.preview.status}`,
			`**Branch:** \`${state.preview.branch}\``,
		);
		for (const pkg of state.preview.packages)
			parts.push(`- ${escapeText(pkg.name)}: ${pkg.url}`);
	}
	const bot = botLogin.replace(/\[bot\]$/, '');
	parts.push(
		'',
		'<details>',
		'<summary>Bot commands</summary>',
		'',
		'Repository writers, maintainers, and administrators can post exactly one command:',
		'',
		`- \`@${bot} classify\`: classify this issue again.`,
		`- \`@${bot} reproduce\`: approve and retry reproduction against the current default branch.`,
		`- \`@${bot} preview\`: retry a fix and preview after an approved, successful reproduction.`,
		'',
		'Commands respect repository feature toggles. PR review is a placeholder. Reproduction executes untrusted code in an isolated sandbox.',
		'',
		'</details>',
		'',
		'---',
		'⚠️ AI-generated results may be incorrect. Review evidence and code before relying on them or installing a preview package.',
	);
	return parts.join('\n');
}
