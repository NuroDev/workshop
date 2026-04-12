import { and, eq, lt } from 'drizzle-orm';
import { db } from '~/db';
import { pdsInstance } from '~/db/schema';
import { deletePds } from '~/lib/provisioning';

/** How long a PDS can stay in "provisioning" or "error" before cleanup (1 hour). */
const STALE_THRESHOLD_MS = 60 * 60 * 1000;

/**
 * Clean up PDS instances that have been stuck in provisioning or error
 * state for too long. Deletes their associated resources (dispatch worker,
 * R2 bucket) and D1 records.
 */
export async function cleanupStaleProvisioning(): Promise<void> {
	const cutoff = new Date(Date.now() - STALE_THRESHOLD_MS);

	const stale = await db.client
		.select({ id: pdsInstance.id })
		.from(pdsInstance)
		.where(and(eq(pdsInstance.status, 'error'), lt(pdsInstance.updatedAt, cutoff)));

	for (const instance of stale) {
		try {
			await deletePds(instance.id);
			console.log(`Cleaned up stale PDS instance: ${instance.id}`);
		} catch (error) {
			console.error(`Failed to clean up PDS ${instance.id}:`, error);
		}
	}
}
