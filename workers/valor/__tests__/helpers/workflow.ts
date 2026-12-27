import { introspectWorkflowInstance } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.mock.ts';

interface MatchPage {
	maps: Array<[team1: number, team2: number] | null>;
	note: string;
	format: string;
	time?: Date;
}

const siteTimeFormat = new Intl.DateTimeFormat('sv-SE', {
	dateStyle: 'short',
	timeStyle: 'medium',
	timeZone: 'America/New_York',
});

let nextMatchId = 1;

function buildPage({ format, maps, note, time }: MatchPage): string {
	const games = maps.map(
		(score, index) => `
			<div class="vm-stats-game" data-game-id="${index}">
				<div class="vm-stats-game-header">
					<div class="team"><div class="score">${score?.[0] ?? ''}</div></div>
					<div class="team"><div class="score">${score?.[1] ?? ''}</div></div>
				</div>
			</div>`,
	);

	return `
		<div class="match-header">
			${time ? `<div class="moment-tz-convert" data-utc-ts="${siteTimeFormat.format(time)}"></div>` : ''}
			<a class="match-header-event"><div>VCT 2027: Pacific Kickoff</div></a>
			<a class="match-header-link mod-1"><div class="wf-title-med">One</div></a>
			<div class="match-header-vs-note">${note}</div>
			<div class="match-header-vs-note">${format}</div>
			<a class="match-header-link mod-2"><div class="wf-title-med">Two</div></a>
		</div>
		${games.join('')}`;
}

/**
 * Runs the Workflow for a match until it completes, without its waits. Each poll sees the
 * next page.
 */
export async function trackMatch(
	pages: Array<Omit<MatchPage, 'format'>>,
	format = 'Bo3',
): Promise<number> {
	const matchId = nextMatchId++;
	const queue = pages.map((page) =>
		buildPage({
			...page,
			format,
		}),
	);
	server.use(
		http.get(`https://www.vlr.gg/${matchId}`, () => HttpResponse.html(queue.shift())),
	);

	const id = `match-${matchId}`;
	await using instance = await introspectWorkflowInstance(env.VALOR, id);
	await instance.modify(async (modifier) => {
		await modifier.disableSleeps();
		await modifier.disableRetryDelays();
	});
	await env.VALOR.create({
		id,
		params: {
			matchId,
		},
	});
	await instance.waitForStatus('complete');

	return matchId;
}
