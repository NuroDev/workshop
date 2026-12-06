---
name: verify-valor-replay
description: "Check a change to valor's MatchTrackerWorkflow against Workflow replay, evictions, and Discord outages. Use when editing workers/valor/src/workflows/, workers/valor/src/utils/discord.ts, or workers/valor/src/utils/match-tracker-helpers.ts, or when a match thread double-pings, loses a post, or stops polling."
---

# Verify valor replay

A Cloudflare Workflow replays `run()` from the top after every sleep and every eviction, serving completed steps from storage. Code that decides anything or sends anything outside `step.do`, or reuses a step name, behaves differently on the replay. That has caused duplicate `@here` pings (fbcfefca), missed early starts (94fd0f54), threads left unarchived (b90310c4), posts lost to one failed Discord write, a late start that reloaded VLR.gg back to back, and a second thread and `@here` ping from retrying a post that had landed.

The check drives the real `MatchTrackerWorkflow.run()` through a simulated engine and a fake Discord forum. It needs no extra tools.

## Promises checked

For every scenario (on time, 20 minutes early, 40 minutes late, live at dispatch, no scheduled time, forfeited), with no faults, then with an eviction at each step boundary, then with each Discord write failing once before Discord applies it, then with each Discord write failing once after Discord applies it:

- One forum thread per match.
- One `@here` ping if the match went live, none otherwise, within 6 minutes of going live.
- One "Map N Complete" post per mid-series map, and one "Match Complete" or "Match Forfeited" post.
- The thread ends archived with the Completed or Forfeited tag.
- No more than 3 VLR.gg page loads in any one minute, and fewer than 400 durable steps.
- Each replay reaches the same step names in the same order.
- No step name repeats within one execution, and every step result survives a JSON round trip. These two are house rules. Cloudflare allows a repeated step name and persists any structured-cloneable value.

## Run it

```bash
pnpm --filter @workers/valor exec vp test run __tests__/replay
```

It also runs in `pnpm test`. To show that it still catches every historic bug, run this from a clean `workers/valor/src`:

```bash
.agents/skills/verify-valor-replay/prove-mutants.sh
```

Each patch in `mutants/` puts back one historic bug, named by the commit that fixed it where there is one. `step-id-reused-across-polls` breaks the house rule against repeated step names instead. The script first runs the model on the unmodified source and stops if it fails. It then fails if the model passes with any patch applied, fails without an `AssertionError` or `ReplayViolation`, or a patch no longer applies. When an intended change makes a patch stale, recreate it so it puts back the same bug in the new code. Logs go to a new temporary directory, and the source is restored on exit.

## Read a failure

The message names the scenario, the fault, and each broken promise, then lists the forum as a reader would see it, for example:

```
Match that starts on time, Discord write 7 failing once:
thread 900 not archived with the complete tag

thread 1 tags=[3,4] archived=false
  T+0.3m @here Live
  T+4.5m Map 1 Complete
  T+8.2m Match Complete
```

Each line under a thread is one message, labelled by its footer status. `@here` marks the ping.

`T+0.3m` is minutes after the scheduled start. "Discord write 7 failing once" means the seventh POST or PATCH answered 503 and changed nothing. "Discord write 7 landing, then answering 503" means Discord applied the seventh write and then answered 503, so the bot cannot tell that it landed. "evicted at boundary 12" means the instance was killed before its twelfth new step and replayed.

A real bug breaks a promise a forum reader would notice. A modelling error looks like a promise that no reader would hold, or an `Unsupported duration` or `Dynamic retry delays` error from the engine. Fix those in `__tests__/replay/engine.ts`, not in the workflow.

`KNOWN_FINDINGS` in `match-tracker.replay.test.ts` lists broken promises the current code has not fixed yet. The model ignores them and fails once one stops reproducing, so a fix must delete its entry. Never add an entry to make a new failure pass.

## Scope and assumptions

- A failed Discord write answers 503, either before or after Discord applies it. The second case is the one where a retried POST can post twice.
- Evictions happen only before a step body runs. An eviction after Discord applied a write but before the step result persisted has the same effect as a write that lands and answers 503.
- Forum and active-thread lookups (GET) never fail. When they do, the code omits tags and skips the thread reuse check on purpose.
- The fake forum honours an enforced nonce for the whole run, where Discord honours it for a few minutes. It lists every unarchived thread as active, and its ids are snowflakes stamped with the fake clock.
- No scenario reaches a 4xx answer. `__tests__/utils/discord.test.ts` checks that a 4xx other than 429 throws `NonRetryableError`, and the engine stops retrying a step on that error.
- VLR.gg never fails. Scenarios use fixed two-map timelines.
- Each sleep always ends the execution, and each executed step takes 1 second. A step that exhausts its retries keeps its error on replay. Defaults follow Cloudflare's documented step config: 5 retries, 10 seconds, exponential.
- One fault per run. Combined faults are not explored.
- `MatchDiscoveryWorkflow` and `dispatchTrackers` are not covered.

## Coverage

| Check                                           | Covers                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `__tests__/replay/match-tracker.replay.test.ts` | `MatchTrackerWorkflow.run`, `_pollLoop`, `_handleUpcoming`, `_onStart`, `_onComplete`, `_onMapComplete`, `_onRoundUpdate` in `src/workflows/match-tracker.workflow.ts`; `handleUpcomingMatch`, `isMatchStale` in `src/utils/match-tracker-helpers.ts`; `sendDiscordMessage`, `editDiscordMessage`, `updateDiscordThread` in `src/utils/discord.ts` |
| `__tests__/replay/engine.ts`                    | Cloudflare Workflows step, sleep, retry, and replay semantics                                                                                                                                                                                                                                                                                      |
| `__tests__/replay/fakes.ts`                     | The VLR.gg match page and the Discord forum endpoints in `src/utils/discord.ts`                                                                                                                                                                                                                                                                    |

Last confirmed against the code at commit `7ca4d876`. When any covered file changes after that commit, read the diff and confirm that the engine, fakes, and promises still describe it. Rerun both commands, then move this commit forward. When a change adds a new hook, Discord endpoint, or step kind, add it to the fakes and to the promises before you trust a pass.
