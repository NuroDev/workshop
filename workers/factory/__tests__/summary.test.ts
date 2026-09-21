import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Classification, FactoryState } from '../src/contracts';
import { escapeText, renderSummary, SUMMARY_MARKER } from '../src/utils/summary';

const classification: Classification = {
	actionability: 'needs-information',
	ignore: false,
	labels: [],
	needsReproduction: false,
	reason: 'A reproduction is missing.',
	summary: 'A plausible bug without enough detail.',
	type: 'Bug',
};
const empty: FactoryState = { queue: [], seen: [] };
afterEach(() => vi.restoreAllMocks());

describe('escapeText', () => {
	it('preserves plain text and escapes HTML, Markdown, and mentions', () => {
		expect(escapeText('plain text')).toBe('plain text');
		expect(escapeText('<b>& @team *bold* [link](url)')).toBe(
			'&lt;b&gt;&amp; @\u200bteam \\*bold\\* \\[link\\]\\(url\\)',
		);
	});
});

describe('renderSummary', () => {
	it('always includes the recovery marker, commands, and AI warning', () => {
		const body = renderSummary(empty, 'custom-factory[bot]');
		expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
		expect(body).toContain('Waiting for triage');
		for (const command of ['classify', 'reproduce', 'preview']) {
			expect(body).toContain(`@custom-factory ${command}`);
		}
		expect(body).toContain('<summary>Bot commands</summary>');
		expect(body).toContain('AI-generated results may be incorrect');
		expect(body).not.toContain('**Issue Type:**');
	});

	it('distinguishes missing information from an ignorable issue and uses clear labels', () => {
		const body = renderSummary({ ...empty, classification }, 'factory');
		expect(body).toContain('**Actionability:** needs-information');
		expect(body).toContain('**Can be ignored:** no');
		expect(body).toContain('**Issue Type:** Bug');
		expect(body).toContain('**Labels:** none');
		expect(body).toContain('**Reproduction needed:** no');
		expect(body).toContain('<summary>Issue summary and reasoning</summary>');
		expect(body).not.toContain('Suggested');
	});

	it('renders ignorable reports and selected labels', () => {
		const body = renderSummary(
			{
				...empty,
				classification: {
					...classification,
					actionability: 'not-actionable',
					ignore: true,
					labels: [
						{
							confidence: 'high',
							evidence: 'Unrelated advertisement',
							name: 'spam',
						},
					],
					needsReproduction: true,
				},
			},
			'factory',
		);
		expect(body).toContain('**Can be ignored:** yes (advisory only)');
		expect(body).toContain('**Labels:** spam (high)');
		expect(body).toContain('spam (high): Unrelated advertisement');
		expect(body).toContain('**Reproduction needed:** yes');
	});

	it.each([false, true])('renders reproduction downloads at expiry=%s', (expired) => {
		vi.spyOn(Date, 'now').mockReturnValue(1000);

		const url = 'https://factory.test/reproductions/token';
		const body = renderSummary(
			{
				...empty,
				reproduction: {
					approvedBy: 'writer',
					artifact: { expiresAt: expired ? 1000 : 2000, key: 'key', url },
					baseSha: 'a'.repeat(40),
					evidence: 'Failure observed',
					fingerprint: 'issue',
					status: 'reproduced',
				},
			},
			'factory',
		);
		expect(body).toContain('**Result:** reproduced');

		if (expired) {
			expect(body).toContain('Reproduction download expired.');
			expect(body).not.toContain(url);
			return;
		}

		expect(body).toContain(`[Download reproduction](${url})`);
		expect(body).toContain('1970-01-01T00:00:02.000Z');
	});

	it('renders candidate status, branch, and package links', () => {
		const body = renderSummary(
			{
				...empty,
				preview: {
					branch: 'factory/issue-1-abcdef123456',
					delivery: 'test',
					packages: [
						{
							name: '@scope/pkg',
							url: 'https://pkg.pr.new/pkg@abc',
						},
					],
					sha: 'a'.repeat(40),
					startedAt: 0,
					status: 'published',
				},
			},
			'factory',
		);
		expect(body).toContain('**Fix preview:** published');
		expect(body).toContain('`factory/issue-1-abcdef123456`');
		expect(body).toContain('https://pkg.pr.new/pkg@abc');
	});

	it('escapes forged markup and includes permanent command help and AI warning', () => {
		const state = {
			classification: {
				actionability: 'actionable',
				ignore: false,
				labels: [
					{
						confidence: 'low',
						evidence: '<script>@everyone</script>',
						name: 'bug',
					},
				],
				needsReproduction: true,
				reason: '@everyone click [here](https://evil.test)',
				summary: '</details><script>bad</script>',
				type: 'Bug',
			},
			queue: [],
			seen: [],
		} satisfies FactoryState;
		const body = renderSummary(state, 'factory[bot]');
		expect(body.startsWith(SUMMARY_MARKER)).toBe(true);
		expect(body).not.toContain('<script>');
		expect(body).not.toContain('@everyone');
		expect(body).toContain('`@factory reproduce`');
		expect(body).toContain('AI-generated results may be incorrect');
	});
});
