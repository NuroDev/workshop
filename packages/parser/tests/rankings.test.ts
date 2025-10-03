import { describe, expect, test } from 'bun:test';

import { parser } from '../src/index';

describe('parser', () => {
	describe('rankings', () => {
		test('should parse rankings from valid HTML', () => {
			const html = `
			<table>
				<tbody>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>1</a></td>
						<td class="rank-item-team">
							<a href="/team/123">
								<img src="//example.com/logo.png" />
								<div>Team Liquid   </div>
							</a>
						</td>
						<td class="rank-item-team-country">Brazil</td>
						<td class="rank-item-rating"><a>1850</a></td>
					</tr>
				</tbody>
			</table>
		`;

			const rankings = parser.rankings(html);

			expect(rankings).toHaveLength(1);
			expect(rankings[0]).toMatchObject({
				rank: 1,
				team: 'Team Liquid',
				country: 'Brazil',
				rating: 1850,
				logoUrl: 'https://example.com/logo.png',
				url: 'https://www.vlr.gg/team/123',
			});
		});

		test('should return empty array when no rankings found', () => {
			const html = '<div></div>';

			const rankings = parser.rankings(html);

			expect(rankings).toHaveLength(0);
		});

		test('should parse multiple rankings', () => {
			const html = `
			<table>
				<tbody>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>1</a></td>
						<td class="rank-item-team">
							<a href="/team/1">
								<img src="https://example.com/team1.png" />
								<div>First Place Team</div>
							</a>
						</td>
						<td class="rank-item-team-country">USA</td>
						<td class="rank-item-rating"><a>2000</a></td>
					</tr>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>2</a></td>
						<td class="rank-item-team">
							<a href="/team/2">
								<img src="https://example.com/team2.png" />
								<div>Second Place Team</div>
							</a>
						</td>
						<td class="rank-item-team-country">South Korea</td>
						<td class="rank-item-rating"><a>1950</a></td>
					</tr>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>3</a></td>
						<td class="rank-item-team">
							<a href="/team/3">
								<img src="https://example.com/team3.png" />
								<div>Third Place Team</div>
							</a>
						</td>
						<td class="rank-item-team-country">Europe</td>
						<td class="rank-item-rating"><a>1900</a></td>
					</tr>
				</tbody>
			</table>
		`;

			const rankings = parser.rankings(html);

			expect(rankings).toHaveLength(3);
			expect(rankings[0].rank).toBe(1);
			expect(rankings[0].team).toBe('First Place Team');
			expect(rankings[1].rank).toBe(2);
			expect(rankings[1].team).toBe('Second Place Team');
			expect(rankings[2].rank).toBe(3);
			expect(rankings[2].team).toBe('Third Place Team');
		});

		test('should normalize whitespace in team names', () => {
			const html = `
			<table>
				<tbody>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>1</a></td>
						<td class="rank-item-team">
							<a href="/team/456">
								<div>Team   With    Spaces</div>
							</a>
						</td>
						<td class="rank-item-team-country">Japan</td>
						<td class="rank-item-rating"><a>1800</a></td>
					</tr>
				</tbody>
			</table>
		`;

			const rankings = parser.rankings(html);

			expect(rankings).toHaveLength(1);
			expect(rankings[0].team).toBe('Team With Spaces');
		});

		test('should handle protocol-relative URLs for logos', () => {
			const html = `
			<table>
				<tbody>
					<tr class="wf-card">
						<td class="rank-item-rank"><a>5</a></td>
						<td class="rank-item-team">
							<a href="/team/789">
								<img src="//cdn.example.com/logo.png" />
								<div>Test Team</div>
							</a>
						</td>
						<td class="rank-item-team-country">China</td>
						<td class="rank-item-rating"><a>1700</a></td>
					</tr>
				</tbody>
			</table>
		`;

			const rankings = parser.rankings(html);

			expect(rankings).toHaveLength(1);
			expect(rankings[0].logoUrl).toBe('https://cdn.example.com/logo.png');
		});
	});
});
