import { describe, expect, it } from 'vitest';
import { pickLogos } from '~/extract/logo-pick';
import type { LogoCandidate } from '~/lib/types';

function make(
	partial: Partial<LogoCandidate> & Pick<LogoCandidate, 'sourceUrl'>,
): LogoCandidate {
	return {
		format: null,
		height: null,
		kind: 'icon',
		sizesHint: null,
		width: null,
		...partial,
	};
}

describe('pickLogos', () => {
	it('prefers SVG over PNG over ICO', () => {
		const result = pickLogos([
			make({ format: 'ico', sourceUrl: 'https://x.com/a.ico' }),
			make({ format: 'png', sourceUrl: 'https://x.com/a.png' }),
			make({ format: 'svg', sourceUrl: 'https://x.com/a.svg' }),
		]);
		expect(result[0]?.format).toBe('svg');
		expect(result[1]?.format).toBe('png');
		expect(result[2]?.format).toBe('ico');
	});

	it('prefers larger explicit sizes', () => {
		const result = pickLogos([
			make({
				format: 'png',
				sizesHint: '32x32',
				sourceUrl: 'https://x.com/sm.png',
			}),
			make({
				format: 'png',
				sizesHint: '512x512',
				sourceUrl: 'https://x.com/lg.png',
			}),
		]);
		expect(result[0]?.sourceUrl).toBe('https://x.com/lg.png');
	});

	it('deduplicates by sourceUrl', () => {
		const result = pickLogos([
			make({ format: 'svg', sourceUrl: 'https://x.com/a.svg' }),
			make({ format: 'svg', sourceUrl: 'https://x.com/a.svg' }),
		]);
		expect(result).toHaveLength(1);
	});
});
