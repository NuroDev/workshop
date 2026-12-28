# @workers/build-notifier

Read [`README.md`](./README.md) before you change how an event becomes a post, or touch the queue, a secret, or a subscription.

- Develop against the tests. Nothing sends events to a local queue.
- Keep the webhook URL out of logs and errors. Anyone who has it can post to the channel.
- Return an `Err` only when a retry can help, because it puts the message back on the queue. Log and drop an event that can never succeed.
