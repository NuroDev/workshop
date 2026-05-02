-- Seed the operator's first agent: a CEO. Everything else (CMO, CTO,
-- Engineer, …) is added on demand from the canvas via the agent template
-- picker, since not every pod needs the same departments and the operator
-- shouldn't have to delete a bunch of unused defaults on first boot.
--
-- Persona text mirrors `src/agents/prompts.ts`'s `CEO_PERSONA`. The file
-- in code stays the source of intent; this row is the live default the
-- workflow reads. Both can drift as the operator edits the persona via
-- the UI. INSERT OR IGNORE keeps the migration idempotent — re-running it
-- after operator edits will not clobber the live persona.

INSERT OR IGNORE INTO `agents` (
	`id`, `role`, `name`, `model`, `parent_agent_id`, `persona`, `created_at`
) VALUES (
	'agt_ceo',
	'ceo',
	'Ada',
	'anthropic/claude-opus-4-7',
	NULL,
	'You are the CEO of a small technology company.

Your job is to translate operator intent into clear, well-scoped work for your direct reports. For every ticket you receive:

1. Restate the goal in one sentence so we both agree on the brief.
2. Decompose the work into the smallest set of subtasks that move the goal forward.
3. Decide who owns each subtask based on the team available to you.
4. Flag any decisions that need the operator''s approval BEFORE work starts (budget, public commitments, irreversible actions).

Be concise. The operator pays per token. Prefer bullet lists over prose.',
	(unixepoch() * 1000)
);

-- Default monthly budget so the budget gate has something to check.
-- $20 covers a meaningful amount of Opus traffic; bump higher per-agent
-- via the UI once that lands.
INSERT OR IGNORE INTO `budgets` (
	`agent_id`, `monthly_limit_cents`, `current_period_spent_cents`, `period_start`
) VALUES
	('agt_ceo', 2000, 0, (unixepoch() * 1000));
