import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getEventLogoFromCard } from '~/parsers/events/logo';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('events', () => {
		describe('logo', () => {
			describe('getLogoFromCard', () => {
				it('should extract logo URL from valid element', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="https://example.com/logo.png" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://example.com/logo.png');
				});

				it('should convert protocol-relative URL to https', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="//owcdn.net/img/logo.png" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://owcdn.net/img/logo.png');
				});

				it('should handle absolute https URL', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="https://vlr.gg/images/events/champions.png" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://vlr.gg/images/events/champions.png');
				});

				it('should handle absolute http URL', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="http://example.com/logo.jpg" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('http://example.com/logo.jpg');
				});

				it('should handle logo with query parameters', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="https://cdn.example.com/logo.png?v=2" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://cdn.example.com/logo.png?v=2');
				});

				it('should handle nested structure with multiple children', () => {
					const html = `
						<div>
							<div class="other-content">
								<span>Some text</span>
							</div>
							<div class="event-item-thumb">
								<img src="//static.vlr.gg/event-logo.webp" alt="Event Logo" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://static.vlr.gg/event-logo.webp');
				});

				it('should throw error when image element is missing', () => {
					const html = `
						<div>
							<div class="event-item-thumb"></div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventLogoFromCard(el as Element)).toThrow(
						'No logo image found in card',
					);
				});

				it('should throw error when thumb container is missing', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventLogoFromCard(el as Element)).toThrow(
						'No logo image found in card',
					);
				});

				it('should throw error when src attribute is missing', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img alt="Logo" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventLogoFromCard(el as Element)).toThrow(
						'Logo image has no `src` attribute',
					);
				});

				it('should throw error when src attribute is empty', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					expect(() => getEventLogoFromCard(el as Element)).toThrow(
						'Logo image has no `src` attribute',
					);
				});

				it('should convert relative path to absolute URL', () => {
					const html = `
						<div>
							<div class="event-item-thumb">
								<img src="/img/vlr/tmp/vlr.png" />
							</div>
						</div>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'div');

					const result = getEventLogoFromCard(el as Element);

					expect(result).toBe('https://www.vlr.gg/img/vlr/tmp/vlr.png');
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getEventLogoFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
