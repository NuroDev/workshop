import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod/mini';

import { db } from '~/db';
import { pdsInstance } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import { deletePds, provisionPds } from '~/lib/provisioning';

const ProvisionInput = z.object({
	dataLocation: z.union([
		z.literal('auto'),
		z.literal('eu'),
		z.literal('wnam'),
		z.literal('enam'),
		z.literal('sam'),
		z.literal('weur'),
		z.literal('eeur'),
		z.literal('apac'),
		z.literal('oc'),
		z.literal('afr'),
		z.literal('me'),
	]),
	handle: z.string().check(z.minLength(1, 'Handle is required')),
	hostname: z
		.string()
		.check(
			z.minLength(3, 'Hostname must be at least 3 characters'),
			z.maxLength(63, 'Hostname must be at most 63 characters'),
			z.regex(
				/^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/,
				'Hostname must be lowercase alphanumeric with optional hyphens',
			),
		),
	password: z
		.string()
		.check(z.minLength(8, 'Password must be at least 8 characters')),
});

/**
 * Get the current user's PDS instance (if any).
 */
export const getUserPds = createServerFn({ method: 'GET' }).handler(
	async () => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) return null;

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});

		return instance ?? null;
	},
);

/**
 * Check if a hostname is available.
 */
export const checkHostnameAvailability = createServerFn({ method: 'GET' })
	.inputValidator((hostname: string) => hostname)
	.handler(async ({ data: hostname }) => {
		const pdsHostname = `${hostname}.pds.example.com`;
		const existing = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.pdsHostname, pdsHostname),
		});
		return { available: !existing };
	});

/**
 * Provision a new PDS instance for the current user.
 */
export const createPds = createServerFn({ method: 'POST' })
	.inputValidator(ProvisionInput)
	.handler(async ({ data }) => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		// Check user doesn't already have a PDS
		const existing = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (existing) throw new Error('You already have a PDS instance.');

		const result = await provisionPds(session.user.id, {
			dataLocation: data.dataLocation,
			handle: data.handle,
			hostname: data.hostname,
			password: data.password,
		});

		return result;
	});

/**
 * Delete the current user's PDS instance.
 */
export const destroyPds = createServerFn({ method: 'POST' }).handler(
	async () => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (!instance) throw new Error('No PDS instance found.');

		await deletePds(instance.id);
		return { success: true };
	},
);
