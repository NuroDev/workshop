---
'@nurodev/workspace': minor
---

Remove the lint checks that `@durability/lint` already makes. 

The `cloudflare/durable-objects/no-unguarded-constructor-alarm` rule is gone, because `durability/no-alarm-changes-in-constructor` reports every alarm that a constructor sets, including one set after a `getAlarm()` check. The `cloudflare/workflows/no-side-effect-outside-step` rule is now `cloudflare/workflows/no-io-outside-step` and reports only I/O, because `durability/no-console-outside-step`, `durability/no-nondeterminism-outside-step` and `durability/deterministic-step-name` report logs, the clock and randomness. Delete a disable comment that names the removed rule, and update one that names the renamed rule.
