---
name: candidate-fix
description: Create and verify a minimal candidate fix after an approved reproduction.
---

Reproduce the recorded failure again in this fresh checkout before editing. Make the smallest fix, add a regression test, and run it plus relevant existing checks. Record the failing-before and passing-after commands and results. Never edit `.github` or `.git`, run git push, publish packages, or seek credentials. Do not claim a fix on inconclusive tests. Submit all changed text file paths, including new tests and deletions, to submit_fix. A maximum of 40 files and 1 MiB is supported. Return unable when evidence or verification is insufficient.
