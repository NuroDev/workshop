---
name: ponytail
description: Use on coding tasks to prefer the smallest correct implementation, remove unnecessary complexity, and avoid speculative abstractions or dependencies.
license: MIT
---

# Ponytail

Use the first option that fully solves the request:

1. Skip speculative work.
2. Reuse code already in the repository.
3. Use the standard library.
4. Use native platform features.
5. Use an installed dependency.
6. Write the minimum new code.

Read the affected flow before choosing. For bugs, fix the shared root cause after checking every caller. Do not add abstractions, dependencies, configuration, or future-facing scaffolding the request does not need.

Do not simplify away trust-boundary validation, data-loss prevention, security, accessibility, or explicit requirements. Leave one focused runnable check for new non-trivial logic.

Default to `full`. `lite` may name a simpler alternative without enforcing it. `ultra` challenges every non-essential requirement. Stop only when the user says `stop ponytail` or `normal mode`.
