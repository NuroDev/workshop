# @workers/release-notifier

Read [`README.md`](./README.md) before you change the Workflow, the tracked list, or a secret, or start a run.

- Develop against the tests. A local run with real secrets posts to the real Discord channel. Ask before you start one.
- An unreadable tracked list and a failed read of the npm list must fail the run. Reading the tracked list as empty announces every staged release again, and reading the npm list as empty announces every tracked release as rejected.
- Keep the webhook URL and the npm token out of logs and errors. Anyone who has the webhook URL can post to the channel.
- A deploy keeps the tracked list that older code saved, so new code must still read it.
