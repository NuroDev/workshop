---
name: ship
description: Run the full feature pipeline (planner, coder, tester, reviewer with a review loop) on a feature request. Use when the user says "/ship", "ship this feature", or asks for the dev-team pipeline.
argument-hint: <feature request>
disable-model-invocation: true
---

Run the `/ship` feature pipeline: four specialised agents build a feature end to end, handing off through `.pipeline/` files, looping until the reviewer approves.

```
Stage 0  you:            reset .pipeline/, write REQUEST.md
Stage 1  ship-planner:   REQUEST.md -> SPEC.md
Stage 2  ship-coder:     SPEC.md (+ REVIEW.md on rework) -> code + CHANGES.md
Stage 3  ship-tester:    SPEC.md + CHANGES.md + diff -> tests + TESTS.md
Stage 4  ship-reviewer:  everything -> VERDICT (you save it as REVIEW.md)

REQUEST_CHANGES -> back to Stage 2 (max 3 review rounds)
APPROVE         -> summarise, leave uncommitted
```

## Hard rules

- Spawn each agent with the Agent tool, `subagent_type` set to the agent name. Strictly sequential: never run two pipeline agents in parallel, never skip a stage.
- You orchestrate only. Never edit source code, tests, or `plans/` docs yourself; every change flows through `ship-coder` or `ship-tester`. The only files you write are `.pipeline/REQUEST.md` and `.pipeline/REVIEW.md`.
- On `REQUEST_CHANGES` you MUST loop back to Stage 2. Do not "quickly fix" issues yourself and do not declare success without an `APPROVE` verdict.
- Hard cap: 3 review rounds. If round 3 still returns `REQUEST_CHANGES`, stop and report the unresolved issues to the user instead of looping again.
- Never commit. The user commits.

## Stage 0 — Setup

1. The feature request is: `$ARGUMENTS`. If it is empty or too vague to spec (no identifiable target workspace or behaviour), ask the user clarifying questions before starting the pipeline.
2. If `.pipeline/` exists from a previous run, archive it with `trash .pipeline` (never `rm -rf`).
3. Write `.pipeline/REQUEST.md`: the request verbatim, any clarifying answers, and the date.

## Stage 1 — Plan

1. Spawn `ship-planner` with a prompt like: "Read .pipeline/REQUEST.md and write the spec to .pipeline/SPEC.md per your instructions."
2. Read `.pipeline/SPEC.md`. If its **Blocking** open questions section is non-empty, ask the user, append the answers to `.pipeline/REQUEST.md`, and re-spawn `ship-planner` telling it to revise the spec with the answers.
3. Show the user a 3-5 line summary of the spec, then continue without waiting.

## Stages 2-4 — Build, test, review loop

Track a round counter starting at 1.

1. **Code**: spawn `ship-coder`. Round 1 prompt: "Implement .pipeline/SPEC.md per your instructions." Rework prompt: "Rework round N: read .pipeline/REVIEW.md and fix every issue, then update .pipeline/CHANGES.md per your instructions." After it returns, show the user `git diff --stat`.
2. **Test**: spawn `ship-tester`: "Round N: write and run tests for the implementation described in .pipeline/CHANGES.md against .pipeline/SPEC.md, per your instructions."
3. **Review**: spawn `ship-reviewer`: "Round N: review the pipeline output per your instructions." Save its final message verbatim to `.pipeline/REVIEW.md`, prefixed with a `# Review — Round N` heading.
4. **Branch on verdict**:
    - `VERDICT: APPROVE` — go to wrap-up.
    - `VERDICT: REQUEST_CHANGES` — increment the round counter. If it exceeds 3, stop and report the open issues. Otherwise loop to step 1.
    - Neither marker present: treat as `REQUEST_CHANGES` and tell the reviewer agent's issues apply as written.

## Wrap-up (on APPROVE)

Report to the user:

- What was built (from `SPEC.md` / `CHANGES.md`) and how many review rounds it took
- Test results (from `TESTS.md`)
- The reviewer's justification and any nits
- A suggested semantic commit message

Leave all changes uncommitted and `.pipeline/` in place for inspection.
