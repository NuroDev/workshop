---
'@nurodev/workers-utils': minor
---

Make `QueueController` wait longer before each retry of a message. The first retry still comes after 30 seconds. Each later one waits twice as long as the one before, up to 15 minutes. Before, every retry came after 30 seconds, so a queue used up its retries during a short outage. To cover a longer outage, raise `max_retries` on the consumer of the queue.
