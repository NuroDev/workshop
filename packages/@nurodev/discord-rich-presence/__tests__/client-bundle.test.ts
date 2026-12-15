import { it, vi } from 'vite-plus/test';

const schemaLibrary = vi.hoisted(() => ({ isLoaded: false }));

vi.mock('zod', async (importOriginal) => {
	schemaLibrary.isLoaded = true;
	return importOriginal();
});

it('loads the client entry without the schema library, which would bloat a browser bundle', async ({
	expect,
}) => {
	await import('#/client.ts');

	expect(schemaLibrary.isLoaded).toBe(false);
});
