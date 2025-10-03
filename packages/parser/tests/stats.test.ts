import { describe, expect, test } from 'bun:test';

import { parser } from '../src/index';

describe('parser', () => {
	describe('stats', () => {
		test('should parse player stats from valid HTML', () => {
			const html = `
			<table class="wf-table">
				<tbody>
					<tr>
						<td></td>
						<td class="mod-player">
							<a href="/player/123">
								<div style="font-weight: 700">TenZ</div>
							</a>
						</td>
						<td>100</td>
						<td>1.5</td>
						<td>250</td>
						<td>1.2</td>
						<td></td>
						<td>150</td>
						<td>0.85</td>
						<td>0.15</td>
						<td>0.25</td>
						<td>0.10</td>
						<td>25%</td>
						<td>15%</td>
						<td></td>
						<td>30</td>
						<td>85</td>
						<td>70</td>
						<td>15</td>
						<td>25</td>
						<td>10</td>
						<td></td>
						<td class="mod-agents">
							<img src="/agents/jett.png" />
							<img src="/agents/reyna.png" />
						</td>
					</tr>
				</tbody>
			</table>
		`;

			const stats = parser.stats(html);

			expect(stats).toHaveLength(1);
			expect(stats[0]).toMatchObject({
				player: 'TenZ',
				rating: 1.5,
				rounds: 100,
				averageCombatScore: 250,
				killDeathRatio: 1.2,
				averageDamagePerRound: 150,
				killsPerRound: 0.85,
				assistsPerRound: 0.15,
				firstKillsPerRound: 0.25,
				firstDeathsPerRound: 0.1,
				headshotPercentage: 25,
				clutchSuccessPercentage: 15,
				maxKills: 30,
				kills: 85,
				deaths: 70,
				assists: 15,
				firstKills: 25,
				firstDeaths: 10,
				agents: ['jett', 'reyna'],
				url: 'https://www.vlr.gg/player/123',
			});
		});

		test('should return empty array when no stats found', () => {
			const html = '<table class="wf-table"><tbody></tbody></table>';

			const stats = parser.stats(html);

			expect(stats).toHaveLength(0);
		});

		test('should parse multiple player stats', () => {
			const html = `
			<table class="wf-table">
				<tbody>
					<tr>
						<td></td>
						<td class="mod-player">
							<a href="/player/1">
								<div style="font-weight: 700">Player 1</div>
							</a>
						</td>
						<td>50</td>
						<td>1.3</td>
						<td>200</td>
						<td>1.1</td>
						<td></td>
						<td>140</td>
						<td>0.80</td>
						<td>0.12</td>
						<td>0.20</td>
						<td>0.08</td>
						<td>20%</td>
						<td>10%</td>
						<td></td>
						<td>25</td>
						<td>40</td>
						<td>35</td>
						<td>6</td>
						<td>10</td>
						<td>4</td>
						<td></td>
						<td class="mod-agents">
							<img src="/agents/sage.png" />
						</td>
					</tr>
					<tr>
						<td></td>
						<td class="mod-player">
							<a href="/player/2">
								<div style="font-weight: 700">Player 2</div>
							</a>
						</td>
						<td>75</td>
						<td>1.4</td>
						<td>220</td>
						<td>1.15</td>
						<td></td>
						<td>145</td>
						<td>0.82</td>
						<td>0.14</td>
						<td>0.22</td>
						<td>0.09</td>
						<td>22%</td>
						<td>12%</td>
						<td></td>
						<td>28</td>
						<td>62</td>
						<td>54</td>
						<td>11</td>
						<td>17</td>
						<td>7</td>
						<td></td>
						<td class="mod-agents">
							<img src="/agents/omen.png" />
							<img src="/agents/brimstone.png" />
						</td>
					</tr>
				</tbody>
			</table>
		`;

			const stats = parser.stats(html);

			expect(stats).toHaveLength(2);
			expect(stats[0].player).toBe('Player 1');
			expect(stats[0].agents).toEqual(['sage']);
			expect(stats[1].player).toBe('Player 2');
			expect(stats[1].agents).toEqual(['omen', 'brimstone']);
		});

		test('should handle org field correctly', () => {
			const html = `
			<table class="wf-table">
				<tbody>
					<tr>
						<td></td>
						<td class="mod-player">
							<a href="/player/456">
								<div style="font-weight: 700">ProPlayer</div>
							</a>
						</td>
						<td>80</td>
						<td>1.6</td>
						<td>260</td>
						<td>1.3</td>
						<td></td>
						<td>155</td>
						<td>0.90</td>
						<td>0.16</td>
						<td>0.26</td>
						<td>0.11</td>
						<td>28%</td>
						<td>18%</td>
						<td></td>
						<td>32</td>
						<td>72</td>
						<td>55</td>
						<td>13</td>
						<td>21</td>
						<td>9</td>
						<td></td>
						<td class="mod-agents"></td>
						<td class="stats-player-country">Sentinels</td>
					</tr>
				</tbody>
			</table>
		`;

			const stats = parser.stats(html);

			expect(stats).toHaveLength(1);
			expect(stats[0].org).toBe('Sentinels');
		});

		test('should handle missing org field as null', () => {
			const html = `
			<table class="wf-table">
				<tbody>
					<tr>
						<td></td>
						<td class="mod-player">
							<a href="/player/789">
								<div style="font-weight: 700">IndependentPlayer</div>
							</a>
						</td>
						<td>60</td>
						<td>1.2</td>
						<td>190</td>
						<td>1.0</td>
						<td></td>
						<td>130</td>
						<td>0.75</td>
						<td>0.10</td>
						<td>0.18</td>
						<td>0.07</td>
						<td>18%</td>
						<td>8%</td>
						<td></td>
						<td>22</td>
						<td>45</td>
						<td>45</td>
						<td>6</td>
						<td>11</td>
						<td>4</td>
						<td></td>
						<td class="mod-agents"></td>
						<td class="stats-player-country"></td>
					</tr>
				</tbody>
			</table>
		`;

			const stats = parser.stats(html);

			expect(stats).toHaveLength(1);
			expect(stats[0].org).toBeNull();
		});
	});
});
