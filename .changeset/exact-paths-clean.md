---
'@nurodev/workspace': patch
---

Fix `forge clean` so that it deletes only the paths that a pattern matches. Before, a matched file or folder with `#`, `?`, `%2e%2e`, or a backslash in its name could make it delete a different path, even outside the workspace.
