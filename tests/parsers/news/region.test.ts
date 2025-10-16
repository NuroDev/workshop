import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getNewsRegionFromCard } from '~/parsers/news/region';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('news', () => {
		describe('region', () => {
			describe('getNewsRegionFromCard', () => {
				it('should extract US region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'us',
						name: 'United States',
					});
				});

				it('should extract EU region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-eu"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'eu',
						name: 'Europe',
					});
				});

				it('should extract JP region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-jp"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'jp',
						name: 'Japan',
					});
				});

				it('should extract KR region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-kr"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'kr',
						name: 'South Korea',
					});
				});

				it('should extract BR region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-br"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'br',
						name: 'Brazil',
					});
				});

				it('should extract CN region code and name', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-cn"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'cn',
						name: 'China',
					});
				});

				it('should handle region element with multiple classes', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon some-other-class mod-au another-class"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getNewsRegionFromCard(el as Element);

					expect(result).toEqual({
						code: 'au',
						name: 'Australia',
					});
				});

				it('should throw error when region element is missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content"></div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsRegionFromCard(el as Element)).toThrow(
						'No region code found in card',
					);
				});

				it('should throw error when class attribute is missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsRegionFromCard(el as Element)).toThrow(
						'No region code found in card',
					);
				});

				it('should throw error when mod- class is missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon other-class"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsRegionFromCard(el as Element)).toThrow(
						'No region code found in card',
					);
				});

				it('should throw error for invalid region code', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-invalid"></i>
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getNewsRegionFromCard(el as Element)).toThrow(
						'Invalid region code: invalid',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getNewsRegionFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
