import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { count, eq, like, or } from 'drizzle-orm';
import { z } from 'zod/mini';
import { db } from '~/db';
import { blobUsage, pdsDomain, pdsInstance, user } from '~/db/schema';
import { getAuth } from '~/lib/auth/server';
import { deletePds } from '~/lib/provisioning';

/**
 * Ensure the current user is an admin. Throws if not.
 */
async function requireAdmin() {
	const headers = getRequestHeaders();
	const auth = getAuth();
	const session = await auth.api.getSession({ headers });
	if (!session) throw new Error('Unauthorized');

	const adminUser = await db.client
		.select({ isAdmin: user.isAdmin })
		.from(user)
		.where(eq(user.id, session.user.id))
		.get();

	if (!adminUser?.isAdmin) throw new Error('Forbidden: admin access required');
	return session;
}

/**
 * Get platform overview stats.
 */
export const getAdminOverview = createServerFn({ method: 'GET' }).handler(async () => {
	await requireAdmin();

	const [totalUsers] = await db.client.select({ count: count() }).from(user);

	const [totalInstances] = await db.client.select({ count: count() }).from(pdsInstance);

	const statusCounts = await db.client
		.select({
			count: count(),
			status: pdsInstance.status,
		})
		.from(pdsInstance)
		.groupBy(pdsInstance.status);

	const statusMap = Object.fromEntries(
		statusCounts.map((row) => [row.status, row.count]),
	);

	return {
		instances: {
			active: statusMap.active ?? 0,
			error: statusMap.error ?? 0,
			provisioning: statusMap.provisioning ?? 0,
			suspended: statusMap.suspended ?? 0,
			total: totalInstances.count,
		},
		users: totalUsers.count,
	};
});

const ListInstancesInput = z.object({
	limit: z.optional(z.number()),
	offset: z.optional(z.number()),
	search: z.optional(z.string()),
	status: z.optional(z.string()),
});

/**
 * List all PDS instances with optional filtering.
 */
export const listInstances = createServerFn({ method: 'POST' })
	.inputValidator(ListInstancesInput)
	.handler(async ({ data }) => {
		await requireAdmin();

		const limit = data.limit ?? 50;
		const offset = data.offset ?? 0;

		let query = db.client
			.select({
				createdAt: pdsInstance.createdAt,
				did: pdsInstance.did,
				handle: pdsInstance.handle,
				id: pdsInstance.id,
				pdsHostname: pdsInstance.pdsHostname,
				provisioningError: pdsInstance.provisioningError,
				status: pdsInstance.status,
				tier: pdsInstance.tier,
				userId: pdsInstance.userId,
			})
			.from(pdsInstance)
			.$dynamic();

		if (data.status) {
			query = query.where(
				eq(
					pdsInstance.status,
					data.status as (typeof import('~/db/schema').PDS_STATUSES)[number],
				),
			);
		}

		if (data.search) {
			const pattern = `%${data.search}%`;
			query = query.where(
				or(
					like(pdsInstance.pdsHostname, pattern),
					like(pdsInstance.handle, pattern),
					like(pdsInstance.did, pattern),
				),
			);
		}

		const instances = await query.limit(limit).offset(offset);

		const [total] = await db.client.select({ count: count() }).from(pdsInstance);

		return { instances, total: total.count };
	});

/**
 * Get detailed info for a specific PDS instance.
 */
export const getInstanceDetail = createServerFn({ method: 'GET' })
	.inputValidator((instanceId: string) => instanceId)
	.handler(async ({ data: instanceId }) => {
		await requireAdmin();

		const instance = await db.client.query.pdsInstance.findFirst({
			where: eq(pdsInstance.id, instanceId),
		});
		if (!instance) throw new Error('Instance not found');

		const domains = await db.client
			.select()
			.from(pdsDomain)
			.where(eq(pdsDomain.pdsInstanceId, instanceId));

		const latestUsage = await db.client
			.select()
			.from(blobUsage)
			.where(eq(blobUsage.pdsInstanceId, instanceId))
			.orderBy(blobUsage.date)
			.limit(1);

		const owner = await db.client
			.select({ email: user.email, id: user.id, name: user.name })
			.from(user)
			.where(eq(user.id, instance.userId))
			.get();

		return {
			domains,
			instance,
			owner,
			usage: latestUsage[0] ?? null,
		};
	});

/**
 * Admin: suspend a PDS instance.
 */
export const suspendInstance = createServerFn({ method: 'POST' })
	.inputValidator((instanceId: string) => instanceId)
	.handler(async ({ data: instanceId }) => {
		await requireAdmin();

		await db.client
			.update(pdsInstance)
			.set({ status: 'suspended', updatedAt: new Date() })
			.where(eq(pdsInstance.id, instanceId));

		return { success: true };
	});

/**
 * Admin: activate a PDS instance.
 */
export const activateInstance = createServerFn({ method: 'POST' })
	.inputValidator((instanceId: string) => instanceId)
	.handler(async ({ data: instanceId }) => {
		await requireAdmin();

		await db.client
			.update(pdsInstance)
			.set({
				provisioningError: null,
				status: 'active',
				updatedAt: new Date(),
			})
			.where(eq(pdsInstance.id, instanceId));

		return { success: true };
	});

/**
 * Admin: delete a PDS instance and all resources.
 */
export const deleteInstance = createServerFn({ method: 'POST' })
	.inputValidator((instanceId: string) => instanceId)
	.handler(async ({ data: instanceId }) => {
		await requireAdmin();
		await deletePds(instanceId);
		return { success: true };
	});
