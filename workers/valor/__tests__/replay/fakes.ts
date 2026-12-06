import { http, HttpResponse } from 'msw/http';

import { server } from '#/tests/mocks/server.ts';

const DISCORD_API = 'https://discord.com/api/v10';

const FORUM_ID = '100';

const GUILD_ID = '10';

const DISCORD_EPOCH_MS = 1_420_070_400_000n;

// January keeps US Eastern at a fixed UTC-5, the zone VLR's `data-utc-ts` uses.
const EASTERN_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Forum tag ids by name, as the mocked forum lists them. */
export const TAGS = { Completed: '5', Forfeited: '6', Live: '4', VCT: '3' } as const;

/** What VLR.gg shows for a match during one stretch of time. */
export interface MatchPage {
	maps: Array<[number, number]>;
	note: 'final' | 'final (forfeit)' | 'live' | null;
}

/** The page VLR.gg serves from `at` until the next phase begins. */
export interface TimelinePhase {
	at: number;
	page: MatchPage;
}

/** A message the bot posted, as Discord stores it. */
export interface PostedMessage {
	components: string;
	id: string;
	pingsHere: boolean;
	postedAt: number;
}

/** A forum thread the bot created, with everything posted into it. */
export interface ForumThread {
	archived: boolean;
	id: string;
	messages: Array<PostedMessage>;
	name: string;
	tags: Array<string>;
}

/** What Discord ends up holding, plus every bot request that answered 503. */
export interface Forum {
	failed: Array<string>;
	requests: number;
	threads: Array<ForumThread>;
}

/**
 * One Discord write (1-based, counting POST and PATCH requests in order) that
 * answers 503 once. With `applied`, Discord commits the write before the
 * response is lost, so the bot cannot tell whether it landed.
 */
export interface DiscordFault {
	applied: boolean;
	write: number;
}

function easternTimestamp(utcMs: number): string {
	return new Date(utcMs - EASTERN_OFFSET_MS)
		.toISOString()
		.replace('T', ' ')
		.slice(0, 19);
}

function renderMatch(page: MatchPage, scheduledAt: number | null): string {
	const maps = page.maps
		.map(
			([team1, team2], index) => `
				<div class="vm-stats-game" data-game-id="${index + 1}">
					<div class="vm-stats-game-header">
						<div class="map"><span>Map ${index + 1}</span></div>
						<div class="team"><div class="score">${team1}</div></div>
						<div class="team mod-right"><div class="score">${team2}</div></div>
					</div>
				</div>`,
		)
		.join('');
	const note = page.note ? `<div class="match-header-vs-note">${page.note}</div>` : '';
	return `<!DOCTYPE html><html><body>
		<div class="match-header">
			<div class="match-header-vs">
				<a class="match-header-link mod-1" href="/team/1/team-a/"><div class="wf-title-med">Team A</div></a>
				<div class="match-header-vs-score">${note}<div class="match-header-vs-note">Bo3</div></div>
				<a class="match-header-link mod-2" href="/team/2/team-b/"><div class="wf-title-med">Team B</div></a>
			</div>
			${scheduledAt === null ? '' : `<div class="match-header-date"><div class="moment-tz-convert" data-utc-ts="${easternTimestamp(scheduledAt)}"></div></div>`}
		</div>
		${maps}
	</body></html>`;
}

/**
 * Serves the match page for whatever phase of `timeline` the fake clock is in,
 * so a poll sees the match as it is at that moment, however late a replay runs.
 * Returns the fake-clock time of every page load.
 */
export function serveTimeline(
	matchId: number,
	scheduledAt: number | null,
	timeline: Array<TimelinePhase>,
): Array<number> {
	const fetches: Array<number> = [];
	server.use(
		http.get(`https://www.vlr.gg/${matchId}`, () => {
			const now = Date.now();
			fetches.push(now);
			const phase = timeline.findLast(({ at }) => at <= now) ?? timeline[0];
			if (!phase) throw new Error('Timeline has no phases');
			return HttpResponse.html(renderMatch(phase.page, scheduledAt));
		}),
	);
	return fetches;
}

/**
 * Fakes the bot's forum. `fault` makes one write answer 503, like a Discord
 * outage that recovers on the next request.
 */
export function fakeForum(fault: DiscordFault | null): Forum {
	const forum: Forum = { failed: [], requests: 0, threads: [] };
	const nonces = new Map<string, { message: PostedMessage; thread: ForumThread }>();
	let sequence = 0n;

	// Snowflakes carry their creation time, which the thread lookup reads.
	function snowflake(): string {
		return String(((BigInt(Date.now()) - DISCORD_EPOCH_MS) << 22n) + sequence++);
	}

	function write(label: string, apply: () => Response): Response {
		forum.requests++;
		if (forum.requests !== fault?.write) return apply();
		if (fault.applied) apply();
		forum.failed.push(fault.applied ? `${label} (applied)` : label);
		return HttpResponse.text('unavailable', { status: 503 });
	}

	function findThread(id: string | undefined): ForumThread | undefined {
		return forum.threads.find((thread) => thread.id === id);
	}

	function post(body: Record<string, unknown>): PostedMessage {
		const components = JSON.stringify(body.components);
		return {
			components,
			id: snowflake(),
			pingsHere: components.includes('@here'),
			postedAt: Date.now(),
		};
	}

	server.use(
		http.get(`${DISCORD_API}/channels/${FORUM_ID}`, () =>
			HttpResponse.json({
				available_tags: Object.entries(TAGS).map(([name, id]) => ({ id, name })),
				guild_id: GUILD_ID,
				id: FORUM_ID,
			}),
		),
		http.get(`${DISCORD_API}/guilds/${GUILD_ID}/threads/active`, () =>
			HttpResponse.json({
				members: [],
				threads: forum.threads
					.filter(({ archived }) => !archived)
					.map(({ id, name }) => ({ id, name, parent_id: FORUM_ID })),
			}),
		),
		http.post(`${DISCORD_API}/channels/${FORUM_ID}/threads`, async ({ request }) => {
			const body = (await request.json()) as Record<string, unknown>;
			return write('thread creation', () => {
				const starter = post(body.message as Record<string, unknown>);
				const thread: ForumThread = {
					archived: false,
					id: starter.id,
					messages: [starter],
					name: String(body.name),
					tags: (body.applied_tags as Array<string> | undefined) ?? [],
				};
				forum.threads.push(thread);
				return HttpResponse.json({
					id: thread.id,
					message: { channel_id: thread.id, id: starter.id },
				});
			});
		}),
		http.post(
			`${DISCORD_API}/channels/:threadId/messages`,
			async ({ params, request }) => {
				const body = (await request.json()) as Record<string, unknown>;
				return write('message', () => {
					const thread = findThread(String(params.threadId));
					if (!thread)
						return HttpResponse.text('unknown channel', { status: 404 });
					// Discord returns the earlier message for a repeated enforced nonce.
					const nonce = body.enforce_nonce === true ? String(body.nonce) : null;
					const earlier = nonce === null ? undefined : nonces.get(nonce);
					if (earlier)
						return HttpResponse.json({
							channel_id: earlier.thread.id,
							id: earlier.message.id,
						});
					const message = post(body);
					thread.messages.push(message);
					if (nonce !== null) nonces.set(nonce, { message, thread });
					return HttpResponse.json({ channel_id: thread.id, id: message.id });
				});
			},
		),
		http.patch(
			`${DISCORD_API}/channels/:threadId/messages/:messageId`,
			async ({ params, request }) => {
				const body = (await request.json()) as Record<string, unknown>;
				return write('edit', () => {
					const message = findThread(String(params.threadId))?.messages.find(
						({ id }) => id === params.messageId,
					);
					if (!message)
						return HttpResponse.text('unknown message', { status: 404 });
					message.components = JSON.stringify(body.components);
					return HttpResponse.json({ id: message.id });
				});
			},
		),
		http.patch(`${DISCORD_API}/channels/:threadId`, async ({ params, request }) => {
			const body = (await request.json()) as Record<string, unknown>;
			return write('thread update', () => {
				const thread = findThread(String(params.threadId));
				if (!thread) return HttpResponse.text('unknown channel', { status: 404 });
				thread.archived = body.archived === true;
				if (Array.isArray(body.applied_tags))
					thread.tags = body.applied_tags as Array<string>;
				return HttpResponse.json({ id: thread.id });
			});
		}),
	);
	return forum;
}
