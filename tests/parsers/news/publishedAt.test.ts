import type { Element } from 'domhandler';
import { describe, expect, it } from 'vitest';

import { getPublishedAtFromCard } from '~/parsers/news/published-at';
import { parseHtml, querySelector } from '~/utils/dom';

describe('parsers', () => {
	describe('news', () => {
		describe('publishedAt', () => {
			describe('getPublishedAtFromCard', () => {
				it('should parse date in standard format', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• October 14, 2025 • by JohnDoe
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(9); // October is month 9 (0-indexed)
					expect(result.getDate()).toBe(14);
				});

				it('should parse date with different month', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-eu"></i>
									• September 28, 2025 • by Editor
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(8); // September is month 8 (0-indexed)
					expect(result.getDate()).toBe(28);
				});

				it('should parse date with single digit day', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-jp"></i>
									• July 4, 2025 • by NewsTeam
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(6); // July is month 6 (0-indexed)
					expect(result.getDate()).toBe(4);
				});

				it('should parse date at start of year', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• January 1, 2025 • by Author
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.toISOString()).toContain('2025-01-01');
				});

				it('should parse date at end of year', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-kr"></i>
									• December 31, 2024 • by VLRStaff
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.toISOString()).toContain('2024-12-31');
				});

				it('should handle date with extra whitespace', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-br"></i>
									•   August 15, 2025   • by Author
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.getFullYear()).toBe(2025);
					expect(result.getMonth()).toBe(7); // August is month 7 (0-indexed)
					expect(result.getDate()).toBe(15);
				});

				it('should parse date from past year', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• March 15, 2024 • by Reporter
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					const result = getPublishedAtFromCard(el as Element);

					expect(result).toBeInstanceOf(Date);
					expect(result.toISOString()).toContain('2024-03-15');
				});

				it('should throw error when date element is missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content"></div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getPublishedAtFromCard(el as Element)).toThrow(
						'Date element not found in news card',
					);
				});

				it('should throw error when date format is invalid', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									Invalid date format
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getPublishedAtFromCard(el as Element)).toThrow(
						'Unable to parse date from text:',
					);
				});

				it('should throw error when date string is unparseable', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									• Invalid Date String • by Author
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getPublishedAtFromCard(el as Element)).toThrow(
						'Invalid date format:',
					);
				});

				it('should throw error when bullets are missing', () => {
					const html = `
						<a class="wf-module-item">
							<div class="wf-module-item-content">
								<div class="ge-text-light">
									<i class="flag-icon mod-us"></i>
									October 14, 2025 by JohnDoe
								</div>
							</div>
						</a>
					`;
					const doc = parseHtml(html);
					const el = querySelector(doc, 'a');

					expect(() => getPublishedAtFromCard(el as Element)).toThrow(
						'Unable to parse date from text:',
					);
				});

				it('should throw error when element is null', () => {
					const html = '<div></div>';
					const doc = parseHtml(html);
					const el = querySelector(doc, '.nonexistent');

					expect(() => getPublishedAtFromCard(el as Element)).toThrow();
				});
			});
		});
	});
});
