# @nurodev/vlr-gg

Reads Valorant esports matches and events from [VLR.gg](https://www.vlr.gg), and follows matches live from a [Cloudflare Workflow](https://developers.cloudflare.com/workflows/). VLR.gg has no public API, so the package parses its pages. It is not affiliated with VLR.gg.

## Setup

```bash
pnpm add @nurodev/vlr-gg better-result
```

To work on the package inside this repository, run `pnpm install` at the repository root.

| Import                      | What it has                                              | Runs in                  |
| :-------------------------- | :------------------------------------------------------- | :----------------------- |
| `@nurodev/vlr-gg/client`    | `VlrClient`, which fetches and parses pages              | Any runtime with `fetch` |
| `@nurodev/vlr-gg/parser`    | The parsers alone, for HTML that you already have        | Any runtime              |
| `@nurodev/vlr-gg/workflows` | `ValorantWorkflowEntrypoint`, which follows matches live | Cloudflare Workers       |

The root export `@nurodev/vlr-gg` is empty. Import from a subpath.

Everything that can fail returns a `Result` from [`better-result`](https://github.com/dmmulroy/better-result).

## Client

```ts
import { VlrClient } from '@nurodev/vlr-gg/client';

const client = new VlrClient({
	userAgent: 'my-app/1.0 (+https://example.com)',
});

const events = await client.listEvents({ region: 'emea', tier: 'vct' });
const matches = await client.listMatches();
const results = await client.listResults({ page: 2 });

const match = await client.getMatch(542_195);
if (match.isOk()) match.value.team1.name;
```

`getEvent` gets one event. Each method makes one request. Name your app in `userAgent` and keep your request rate low.

## Parser

```ts
import { parseMatch } from '@nurodev/vlr-gg/parser';

const match = parseMatch(html, 542_195);
if (match.isErr()) match.error; // A `MarkupError`, with the page and the selector that found nothing
```

`parseEvent`, `parseEvents` and `parseMatches` read the other pages. What a page leaves out is `null`, and a team that is not decided yet is named `TBD`. Times are ISO 8601 in UTC, although the site marks US Eastern times as UTC. Dates and prizes of events stay in the words of the site.

## Workflow

Extend `ValorantWorkflowEntrypoint` in place of `WorkflowEntrypoint`, and override the hooks that you need. This one posts to a chat when a match starts, and replies to that post with the result.

```ts
import { ValorantWorkflowEntrypoint } from '@nurodev/vlr-gg/workflows';
import type {
	MatchContext,
	ValorantHookResult,
	ValorantWorkflowOptions,
} from '@nurodev/vlr-gg/workflows';

interface State {
	postId: string;
}

export class MatchesWorkflow extends ValorantWorkflowEntrypoint<Env, State> {
	protected override configure(): ValorantWorkflowOptions {
		return {
			tier: 'vct',
			userAgent: 'my-app/1.0 (+https://example.com)',
			workflow: this.env.MATCHES,
		};
	}

	protected override async onMatchStart({
		match,
	}: MatchContext<State>): ValorantHookResult<State> {
		const post = await createPost(`${match.team1.name} vs ${match.team2.name}`);
		return post.map(({ id }) => ({ postId: id }));
	}

	protected override async onMatchComplete({
		match,
		state,
	}: MatchContext<State>): ValorantHookResult<State> {
		if (state === null) return;

		const reply = await createReply(
			state.postId,
			`${match.team1.score} : ${match.team2.score}`,
		);
		return reply.map(() => state);
	}
}
```

Give the Workflow a schedule, and a binding to itself. In `cloudflare.config.ts`:

```ts
env: {
	MATCHES: bindings.workflow({
		exportName: 'MatchesWorkflow',
		name: 'matches',
		worker: 'my-worker',
	}),
},
exports: {
	MatchesWorkflow: exports.workflow({
		name: 'matches',
		schedules: '0 * * * *',
	}),
},
```

One class does two jobs. A scheduled run finds the matches of the tier and starts a run for each that has none, with the id `match-<id>`. That run follows its match to the end. To follow one match yourself, create a run with the params `{ matchId }`.

### Hooks

| Hook              | When it runs                                                                                                                               |
| :---------------- | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `onMatchDelayed`  | The match has not started 30 minutes after its scheduled time. Once for each scheduled time.                                               |
| `onMatchStart`    | The match goes live.                                                                                                                       |
| `onRoundComplete` | The live match has more rounds than in any poll before. Rounds between two polls count as one.                                             |
| `onMapComplete`   | A map ended, the last one too. Once for each map.                                                                                          |
| `onMatchComplete` | The match has a result. `match.status` is `completed` or `forfeited`.                                                                      |
| `onTrackingEnd`   | Last, unless the page of the match could never be read. `outcome` is `cancelled`, `completed`, `forfeited`, or `unresolved` for no result. |

A match that is over when its run begins skips `onMatchStart`. Override `shouldTrack` to leave out matches that the tier includes.

- **Failures:** each hook is a Workflow step. When it throws or returns an `Err`, it runs again, up to five times. Then the failure goes to `logger` and the run goes on with the next event. It does not run again when the `Err` is an `HttpError` of `@nurodev/workers-utils/fetch` with a `4xx` status other than `408` or `429`, because the same request fails again.
- **Repeats:** a hook can run again after it worked, if the Worker stops before the step is saved. Make its effect safe to repeat.
- **State:** class fields do not last between hooks. Return what the next hook needs, and it arrives as `state`. A hook that returns nothing keeps the state as it was. The state must be serializable.

### Timing

- Before a match, the run sleeps until 30 minutes before the scheduled start, and wakes at least every 12 hours to notice a new time.
- It polls every 30 seconds while the match is live and in the half hour after its scheduled start, and every 5 minutes just before that.
- When the site is down it waits longer after each failure, up to 5 minutes, or as long as `Retry-After` asks.
- It gives up 72 hours after the scheduled start, with the outcome `unresolved`.

### Stopping a run

A scheduled run restarts the runs of listed matches that failed or were terminated. To stop following a match, pause its run, or leave the match out in `shouldTrack`.

## Testing

The tests read pages that were saved from the site, so they cannot tell when the site changes its markup. This checks the parsers against the live site:

```bash
VLR_LIVE=1 vp test run __tests__/client.test.ts
```
