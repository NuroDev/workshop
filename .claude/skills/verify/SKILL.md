---
name: verify
description: Run the full verification suite (format check, lint, typecheck, tests) to validate changes before committing.
---

Run the full verification suite for the monorepo. Execute these commands in sequence, stopping on first failure:

```bash
bun run check
bun run typecheck
bun run test
```

If any step fails:

1. Report which step failed and the relevant error output
2. Attempt to fix the issue
3. Re-run the failed step to confirm the fix
4. Continue with remaining steps

If all steps pass, report success concisely.
