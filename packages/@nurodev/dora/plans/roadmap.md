## Now

- Stable enough to power a single consumer (the personal site Worker).

## Next

- Replace `TODO(@nurodev): Add documentation` JSDoc stubs on `DoraListener` and `getPresence`.
- Support subscribing to multiple user IDs per WebSocket connection (attachment already hints at `subscribedUserIds` plural in `fetch`, but `Initialize` only stores a single `subscribedUserId`).

## Later

- Publish to npm (currently `private: true`, version `0.0.1`).
- Round-trip integration tests covering the full Gateway → DO storage → client WS broadcast path.
- Expose more activity types beyond Spotify (id `2`), custom status (id `4`), and VS Code (application id `383226320970055681`).

## Open questions

- Should `DoraListener` own the bot token via constructor injection rather than a public `token!` field that must be set before `onStartup`?
- Is the `gatewayHealth` JSON response on non-WS requests the right default, or should `fetch` 404 for unknown paths?
