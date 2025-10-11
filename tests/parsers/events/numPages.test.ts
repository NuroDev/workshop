import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EventTierIdMap, getTotalNumPages } from '~/parsers/events/numPages';

describe('parsers', () => {
	describe('events', () => {
		describe('numPages', () => {
			beforeEach(() => {
				vi.clearAllMocks();
				vi.spyOn(globalThis, 'fetch');
			});

			describe('getTotalNumPages', () => {
				it('should extract total number of pages from pagination', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>1</a>
							<a>2</a>
							<a>3</a>
							<a>4</a>
							<a>5</a>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getTotalNumPages('all');

					expect(result).toBe(5);
					expect(globalThis.fetch).toHaveBeenCalledWith(
						'https://www.vlr.gg/events?region=all&tier=all',
						expect.any(Object),
					);
				});

				it('should work with tier ID from EventTierIdMap', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>1</a>
							<a>2</a>
							<a>3</a>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getTotalNumPages(EventTierIdMap.vct);

					expect(result).toBe(3);
					expect(globalThis.fetch).toHaveBeenCalledWith(
						'https://www.vlr.gg/events?region=all&tier=60',
						expect.any(Object),
					);
				});

				it('should handle single page (no pagination)', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>1</a>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getTotalNumPages('all');

					expect(result).toBe(1);
				});

				it('should handle large page numbers', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>1</a>
							<a>...</a>
							<a>98</a>
							<a>99</a>
							<a>100</a>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getTotalNumPages('all');

					expect(result).toBe(100);
				});

				it('should handle pagination with whitespace', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>  1  </a>
							<a>  2  </a>
							<a>  10  </a>
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValueOnce(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					const result = await getTotalNumPages('all');

					expect(result).toBe(10);
				});

				it('should work with all tier IDs from EventTierIdMap', async () => {
					const mockHtml = `
						<div class="action-container-pages">
							<a>1</a>
							<a>2</a>
						</div>
					`;

					// Test each tier
					const tiers = Object.entries(EventTierIdMap);
					for (const [, tierId] of tiers) {
						vi.clearAllMocks();
						vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
							new Response(mockHtml, {
								status: 200,
								headers: { 'Content-Type': 'text/html' },
							}),
						);

						const result = await getTotalNumPages(tierId);

						expect(result).toBe(2);
						expect(globalThis.fetch).toHaveBeenCalledWith(
							`https://www.vlr.gg/events?region=all&tier=${tierId}`,
							expect.any(Object),
						);
					}
				});

				it('should throw error for empty pagination container', async () => {
					const mockHtml = `
						<div class="action-container-pages">
						</div>
					`;

					vi.mocked(globalThis.fetch).mockResolvedValue(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					await expect(getTotalNumPages('all')).rejects.toThrow();
					await expect(getTotalNumPages('all')).rejects.toThrow();
					await expect(getTotalNumPages('all')).rejects.toThrow();
				});

				it('should throw error for missing pagination container', async () => {
					const mockHtml = '<div>No pagination here</div>';

					vi.mocked(globalThis.fetch).mockResolvedValue(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					await expect(getTotalNumPages('all')).rejects.toThrow();
					await expect(getTotalNumPages('all')).rejects.toThrow();
					await expect(getTotalNumPages('all')).rejects.toThrow();
				});
			});

			describe('EventTierIdMap', () => {
				it('should have correct tier ID mappings', () => {
					expect(EventTierIdMap.vct).toBe('60');
					expect(EventTierIdMap.vcl).toBe('61');
					expect(EventTierIdMap.t3).toBe('62');
					expect(EventTierIdMap.game_changers).toBe('63');
					expect(EventTierIdMap.collegiate).toBe('64');
					expect(EventTierIdMap.offseason).toBe('67');
				});

				it('should have all enum values mapped', () => {
					const enumValues = [
						'collegiate',
						'game_changers',
						'offseason',
						't3',
						'vcl',
						'vct',
					] as const;

					for (const value of enumValues) {
						expect(EventTierIdMap[value]).toBeDefined();
						expect(typeof EventTierIdMap[value]).toBe('string');
					}
				});
			});
		});
	});
});
