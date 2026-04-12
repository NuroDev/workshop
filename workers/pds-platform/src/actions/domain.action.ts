import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod/mini';
import { db } from '~/db';
import { pdsDomain, pdsInstance } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';

const AddDomainInput = z.object({
	domain: z
		.string()
		.check(
			z.minLength(3, 'Domain is required'),
			z.regex(
				/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/,
				'Invalid domain format',
			),
		),
});

/**
 * Get the current user's PDS instance with its domains.
 */
export const getPdsWithDomains = createServerFn({ method: 'GET' }).handler(async () => {
	const headers = getRequestHeaders();
	const auth = getAuth();
	const session = await auth.api.getSession({ headers });
	if (!session) return null;

	const instance = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.userId, session.user.id),
	});
	if (!instance) return null;

	const domains = await db.client
		.select()
		.from(pdsDomain)
		.where(eq(pdsDomain.pdsInstanceId, instance.id));

	return { domains, pds: instance };
});

/**
 * Add a custom domain to the user's PDS.
 * Generates a verification token the user must add as a DNS TXT record.
 */
export const addCustomDomain = createServerFn({ method: 'POST' })
	.inputValidator(AddDomainInput)
	.handler(async ({ data }) => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (!instance) throw new Error('No PDS instance found.');

		// Check domain isn't already registered
		const existing = await db.client.query.pdsDomain.findFirst({
			where: eq(pdsDomain.domain, data.domain),
		});
		if (existing) throw new Error('This domain is already in use.');

		const verificationToken = `pds-verify=${nanoid(32)}`;
		const now = new Date();

		await db.client.insert(pdsDomain).values({
			createdAt: now,
			domain: data.domain,
			id: `dom_${nanoid()}`,
			isPrimary: false,
			pdsInstanceId: instance.id,
			type: 'custom',
			updatedAt: now,
			verificationStatus: 'pending',
			verificationToken,
		});

		return {
			did: instance.did,
			domain: data.domain,
			verificationToken,
		};
	});

/**
 * Remove a custom domain from the user's PDS.
 */
export const removeCustomDomain = createServerFn({ method: 'POST' })
	.inputValidator((domainId: string) => domainId)
	.handler(async ({ data: domainId }) => {
		const headers = getRequestHeaders();
		const auth = getAuth();
		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.userId, session.user.id),
		});
		if (!instance) throw new Error('No PDS instance found.');

		// Only allow deleting custom domains, not the primary subdomain
		const domain = await db.client.query.pdsDomain.findFirst({
			where: and(
				eq(pdsDomain.id, domainId),
				eq(pdsDomain.pdsInstanceId, instance.id),
				eq(pdsDomain.type, 'custom'),
			),
		});

		if (!domain) throw new Error('Domain not found or cannot be removed.');

		await db.client.delete(pdsDomain).where(eq(pdsDomain.id, domainId));

		return { success: true };
	});
