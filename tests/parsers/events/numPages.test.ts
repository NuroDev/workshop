import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EventTierEnum, EventTierIdMap } from '~/parsers/events';
import { getTotalNumEventPages } from '~/parsers/events/num-pages';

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

					const result = await getTotalNumEventPages('all');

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

					const result = await getTotalNumEventPages(EventTierIdMap.vct);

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

					const result = await getTotalNumEventPages('all');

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

					const result = await getTotalNumEventPages('all');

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

					const result = await getTotalNumEventPages('all');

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

						const result = await getTotalNumEventPages(tierId);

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

					await expect(getTotalNumEventPages('all')).rejects.toThrow();
					await expect(getTotalNumEventPages('all')).rejects.toThrow();
					await expect(getTotalNumEventPages('all')).rejects.toThrow();
				});

				it('should throw error for missing pagination container', async () => {
					const mockHtml = '<div>No pagination here</div>';

					vi.mocked(globalThis.fetch).mockResolvedValue(
						new Response(mockHtml, {
							status: 200,
							headers: { 'Content-Type': 'text/html' },
						}),
					);

					await expect(getTotalNumEventPages('all')).rejects.toThrow();
					await expect(getTotalNumEventPages('all')).rejects.toThrow();
					await expect(getTotalNumEventPages('all')).rejects.toThrow();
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

			describe('EventTierEnum', () => {
				it('should accept all valid tier values', () => {
					const validValues = [
						'collegiate',
						'game_changers',
						'offseason',
						't3',
						'vcl',
						'vct',
					] as const;

					for (const value of validValues) {
						const result = EventTierEnum.safeParse(value);
						expect(result.success).toBe(true);
						if (result.success) {
							expect(result.data).toBe(value);
						}
					}
				});

				it('should reject invalid tier values', () => {
					const invalidValues = [
						'invalid',
						'VCT',
						'vct-international',
						'',
						null,
						undefined,
						123,
						{},
						[],
					];

					for (const value of invalidValues) {
						const result = EventTierEnum.safeParse(value);
						expect(result.success).toBe(false);
					}
				});

				it('should have all expected enum values', () => {
					expect(EventTierEnum.enum.collegiate).toBe('collegiate');
					expect(EventTierEnum.enum.game_changers).toBe('game_changers');
					expect(EventTierEnum.enum.offseason).toBe('offseason');
					expect(EventTierEnum.enum.t3).toBe('t3');
					expect(EventTierEnum.enum.vcl).toBe('vcl');
					expect(EventTierEnum.enum.vct).toBe('vct');
				});

				it('should have correct number of enum values', () => {
					const enumValues = Object.keys(EventTierEnum.enum);
					expect(enumValues).toHaveLength(6);
				});

				it('should provide enum options array', () => {
					const options = EventTierEnum.options;
					expect(options).toEqual([
						'collegiate',
						'game_changers',
						'offseason',
						't3',
						'vcl',
						'vct',
					]);
				});

				it('should return error details for invalid input', () => {
					const result = EventTierEnum.safeParse('invalid_tier');
					expect(result.success).toBe(false);
					if (!result.success) {
						expect(result.error.issues).toHaveLength(1);
						expect(result.error.issues[0].code).toBe('invalid_value');
					}
				});
			});
		});
	});
});
