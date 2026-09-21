# Factory Worker

- Use one Flue `Factory` Durable Object per repository ID and issue/PR number. Sandbox containers are execution resources, not additional coordinators.
- Keep GitHub credentials in trusted Worker code. Never expose write tools or credentials to a sandbox.
- Read configuration from the repository's default branch only. Writer permission checks and reproduction approval belong in code, not prompts.
- Run root checks and `pnpm --filter @workers/factory build` before finishing.
