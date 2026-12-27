interface MatchPage {
	maps?: Array<[team1: number, team2: number] | null>;
	note: string;
	time?: Date | string;
	winner?: 'team1' | 'team2';
}

const easternFormat = new Intl.DateTimeFormat('sv-SE', {
	dateStyle: 'short',
	timeStyle: 'medium',
	timeZone: 'America/New_York',
});

/**
 * Builds the page of a match with the markup of the site.
 */
export function buildMatchPage({
	maps = [],
	note = '',
	time,
	winner,
}: Partial<MatchPage>): string {
	const schedule = typeof time === 'object' ? easternFormat.format(time) : time;
	const games = maps.map((scores, index) => {
		const [team1, team2] = (scores ?? ['', '']).map(
			(score) => `<div class="score">${score}</div>`,
		);
		return `
			<div class="vm-stats-game" data-game-id="${index + 1}">
				<div class="vm-stats-game-header">
					<div class="team">${team1}</div>
					<div class="map"><span>Map ${index + 1}</span></div>
					<div class="team mod-right">${team2}</div>
				</div>
			</div>`;
	});

	return `
		<div class="match-header">
			${schedule === undefined ? '' : `<div class="moment-tz-convert" data-utc-ts="${schedule}"></div>`}
			<a class="match-header-link mod-1" href="/team/1/one"><div class="wf-title-med">One</div></a>
			<div class="match-header-vs-score">
				<div class="match-header-vs-note">${note}</div>
				<div class="sp-hide">
					<span ${winner === 'team1' ? 'class="match-header-vs-score-winner"' : ''}>0</span>
					<span class="match-header-vs-score-colon">:</span>
					<span ${winner === 'team2' ? 'class="match-header-vs-score-winner"' : ''}>0</span>
				</div>
			</div>
			<a class="match-header-link mod-2" href="/team/2/two"><div class="wf-title-med">Two</div></a>
		</div>
		${games.join('')}`;
}

/**
 * Builds a list of upcoming matches with the markup of the site.
 */
export function buildMatchesPage(matches: Array<{ event: string; id: number }>): string {
	return matches
		.map(
			({ event, id }) => `
				<a class="match-item" href="/${id}/one-vs-two">
					<div class="match-item-event">
						<div class="match-item-event-series">Playoffs</div>
						${event}
					</div>
				</a>`,
		)
		.join('');
}

/**
 * Builds a list of events with the markup of the site.
 */
export function buildEventsPage(titles: Array<string>): string {
	const events = titles.map(
		(title, index) => `
			<a class="event-item" href="/event/${index + 1}/event">
				<div class="event-item-title">${title}</div>
			</a>`,
	);

	return `<div class="events-container">${events.join('')}</div>`;
}
