import { describe, expect, test } from 'bun:test';

import { parser } from '../src/index';

describe('parser', () => {
	describe('matches', () => {
		test('should parse live matches from valid HTML', () => {
			const html = `
			<a class="wf-module-item match-item" href="/match/123">
				<div class="ml-eta">in 2h</div>
				<div class="match-item-event">VCT Masters<span>extra</span></div>
				<div class="match-item-event-series">Grand Final</div>
				<div class="ml-status">Live</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<i class="flag mod-us"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team A<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score">13</div>
					</div>
					<div class="match-item-vs-team">
						<i class="flag mod-kr"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team B<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score">11</div>
					</div>
				</div>
				<div class="match-item-icon">
					<img src="//example.com/icon.png" />
				</div>
				<div class="match-item-time">12:00 PM</div>
			</a>
		`;

			const matches = parser.matches.live(html);

			expect(matches).toHaveLength(1);
			expect(matches[0]).toMatchObject({
				eta: 'in 2h',
				event: 'VCT Masters',
				series: 'Grand Final',
				status: 'Live',
				teams: [
					{ flag: 'us', name: 'Team A', score: '13' },
					{ flag: 'kr', name: 'Team B', score: '11' },
				],
				thumbnailUrl: 'https://example.com/icon.png',
				time: '12:00 PM',
				url: 'https://www.vlr.gg/match/123',
			});
		});

		test('should return empty array when no live matches found', () => {
			const html = '<div></div>';

			const matches = parser.matches.live(html);

			expect(matches).toHaveLength(0);
		});

		test('should filter out non-live matches', () => {
			const html = `
			<a class="wf-module-item match-item" href="/match/1">
				<div class="ml-status">Upcoming</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team X</div>
						</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team Y</div>
						</div>
					</div>
				</div>
			</a>
			<a class="wf-module-item match-item" href="/match/2">
				<div class="ml-status">Live</div>
				<div class="match-item-event">Tournament</div>
				<div class="match-item-event-series">Semi Final</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<i class="flag mod-eu"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team C</div>
						</div>
						<div class="match-item-vs-team-score">5</div>
					</div>
					<div class="match-item-vs-team">
						<i class="flag mod-br"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team D</div>
						</div>
						<div class="match-item-vs-team-score">3</div>
					</div>
				</div>
			</a>
		`;

			const matches = parser.matches.live(html);

			expect(matches).toHaveLength(1);
			expect(matches[0].status).toBe('Live');
			expect(matches[0].teams[0].name).toBe('Team C');
		});
	});

	describe('match results', () => {
		test('should parse match results from valid HTML', () => {
			const html = `
			<a class="wf-module-item match-item" href="/result/456">
				<div class="ml-eta">1d ago</div>
				<div class="match-item-event">Champions<span>extra</span></div>
				<div class="match-item-event-series">Final</div>
				<div class="ml-status">Completed</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<i class="flag mod-na"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Winner<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score">3</div>
					</div>
					<div class="match-item-vs-team">
						<i class="flag mod-apac"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Runner Up<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score">1</div>
					</div>
				</div>
				<div class="match-item-icon">
					<img src="https://example.com/trophy.png" />
				</div>
				<div class="match-item-time">Yesterday</div>
			</a>
		`;

			const matches = parser.matches.results(html);

			expect(matches).toHaveLength(1);
			expect(matches[0]).toMatchObject({
				eta: '1d ago',
				event: 'Champions',
				series: 'Final',
				status: 'Completed',
				teams: [
					{ flag: 'na', name: 'Winner', score: '3' },
					{ flag: 'apac', name: 'Runner Up', score: '1' },
				],
				thumbnailUrl: 'https://example.com/trophy.png',
				time: 'Yesterday',
				url: 'https://www.vlr.gg/result/456',
			});
		});

		test('should parse multiple match results', () => {
			const html = `
			<a class="wf-module-item match-item" href="/result/1">
				<div class="ml-status">Done</div>
				<div class="match-item-event">Event 1</div>
				<div class="match-item-event-series">Series 1</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team 1</div>
						</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team 2</div>
						</div>
					</div>
				</div>
			</a>
			<a class="wf-module-item match-item" href="/result/2">
				<div class="ml-status">Finished</div>
				<div class="match-item-event">Event 2</div>
				<div class="match-item-event-series">Series 2</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team 3</div>
						</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team 4</div>
						</div>
					</div>
				</div>
			</a>
		`;

			const matches = parser.matches.results(html);

			expect(matches).toHaveLength(2);
			expect(matches[0].teams[0].name).toBe('Team 1');
			expect(matches[1].teams[0].name).toBe('Team 3');
		});
	});

	describe('upcoming matches', () => {
		test('should parse upcoming matches from valid HTML', () => {
			const html = `
			<a class="wf-module-item match-item" href="/match/789">
				<div class="ml-eta">in 5h</div>
				<div class="match-item-event">VCT Playoffs<span>extra</span></div>
				<div class="match-item-event-series">Quarter Final</div>
				<div class="ml-status">Upcoming</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<i class="flag mod-emea"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team X<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score"></div>
					</div>
					<div class="match-item-vs-team">
						<i class="flag mod-cn"></i>
						<div class="match-item-vs-team-name">
							<div class="text-of">Team Y<span>extra</span></div>
						</div>
						<div class="match-item-vs-team-score"></div>
					</div>
				</div>
				<div class="match-item-icon">
					<img src="//example.com/upcoming.png" />
				</div>
				<div class="match-item-time">5:00 PM</div>
			</a>
		`;

			const matches = parser.matches.upcoming(html);

			expect(matches).toHaveLength(1);
			expect(matches[0]).toMatchObject({
				eta: 'in 5h',
				event: 'VCT Playoffs',
				series: 'Quarter Final',
				status: 'Upcoming',
				teams: [
					{ flag: 'emea', name: 'Team X', score: '' },
					{ flag: 'cn', name: 'Team Y', score: '' },
				],
				thumbnailUrl: 'https://example.com/upcoming.png',
				time: '5:00 PM',
				url: 'https://www.vlr.gg/match/789',
			});
		});

		test('should filter out non-upcoming matches', () => {
			const html = `
			<a class="wf-module-item match-item" href="/match/1">
				<div class="ml-status">Live</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team A</div>
						</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team B</div>
						</div>
					</div>
				</div>
			</a>
			<a class="wf-module-item match-item" href="/match/2">
				<div class="ml-status">Upcoming</div>
				<div class="match-item-event">Test Event</div>
				<div class="match-item-event-series">Test Series</div>
				<div class="match-item-vs">
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team C</div>
						</div>
					</div>
					<div class="match-item-vs-team">
						<div class="match-item-vs-team-name">
							<div class="text-of">Team D</div>
						</div>
					</div>
				</div>
			</a>
		`;

			const matches = parser.matches.upcoming(html);

			expect(matches).toHaveLength(1);
			expect(matches[0].status).toBe('Upcoming');
			expect(matches[0].teams[0].name).toBe('Team C');
		});
	});
});
