import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getEventRegionFromCard } from '~/parsers/events/region';
import { RegionCodeEnum } from '~/parsers/shared/region';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('region', () => {
			describe('getRegionFromCard', () => {
				it('should extract region code for US', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i class="flag mod-us"></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventRegionFromCard(el as Element);

					expect(result).toBe('us');
				});

				it('should extract region code for Japan', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i class="flag mod-jp"></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventRegionFromCard(el as Element);

					expect(result).toBe('jp');
				});

				it('should extract region code for Europe', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i class="flag mod-eu"></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventRegionFromCard(el as Element);

					expect(result).toBe('eu');
				});

				it('should handle region with multiple classes on flag element', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i class="flag mod-br additional-class"></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventRegionFromCard(el as Element);

					expect(result).toBe('br');
				});

				it('should throw error when region element is missing', () => {
					const html = '<div><div class="event-item-inner"></div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventRegionFromCard(el as Element)).toThrow(
						'No region code found in card',
					);
				});

				it('should throw error when flag element has no class attribute', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventRegionFromCard(el as Element)).toThrow(
						'No region code found in card',
					);
				});

				it('should throw error when region code is invalid', () => {
					const html = `
						<div>
							<div class="event-item-inner">
								<div>
									<div class="mod-location">
										<i class="flag mod-invalid"></i>
									</div>
								</div>
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventRegionFromCard(el as Element)).toThrow(
						'Invalid region code: invalid',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getEventRegionFromCard(el as Element)).toThrow();
				});

				it('should handle all valid region codes', () => {
					const validRegions = Object.values(RegionCodeEnum.enum);
					for (const regionCode of validRegions) {
						const html = `
							<div>
								<div class="event-item-inner">
									<div>
										<div class="mod-location">
											<i class="flag mod-${regionCode}"></i>
										</div>
									</div>
								</div>
							</div>
						`;
						const doc = parseHtml(html);
						const el = querySelector(doc, 'div');

						const result = getEventRegionFromCard(el as Element);

						expect(result).toBe(regionCode);
					}
				});
			});
		});
	});
});
