import { eq } from 'drizzle-orm';
import { db } from '~/db';
import { blobUsage, pdsInstance } from '~/db/schema';

// ──────────────────────────────────────────
// Tier Limits
// ──────────────────────────────────────────

/** Blob storage limits per tier in bytes. */
export const TIER_LIMITS = {
	free: 1_073_741_824, // 1 GB
	pro: 10_737_418_240, // 10 GB
} as const;

/** Usage threshold (0-1) at which to show a warning. */
export const USAGE_WARNING_THRESHOLD = 0.8;

// ──────────────────────────────────────────
// Usage Queries
// ──────────────────────────────────────────

interface UsageSummary {
	limitBytes: number;
	objectCount: number;
	overLimit: boolean;
	storageBytesUsed: number;
	tier: 'free' | 'pro';
	usagePercent: number;
	warning: boolean;
}

/**
 * Get the current blob usage summary for a PDS instance.
 * Reads the most recent daily snapshot from blob_usage.
 */
export async function getUsageSummary(pdsId: string): Promise<UsageSummary> {
	const instance = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.id, pdsId),
	});

	if (!instance) {
		throw new Error(`PDS instance "${pdsId}" not found.`);
	}

	const tier = instance.tier as 'free' | 'pro';
	const limitBytes = TIER_LIMITS[tier];

	// Get the most recent usage snapshot
	const latestUsage = await db.client
		.select()
		.from(blobUsage)
		.where(eq(blobUsage.pdsInstanceId, pdsId))
		.orderBy(blobUsage.date)
		.limit(1);

	const storageBytesUsed = latestUsage[0]?.storageBytesUsed ?? 0;
	const objectCount = latestUsage[0]?.objectCount ?? 0;
	const usagePercent = limitBytes > 0 ? storageBytesUsed / limitBytes : 0;

	return {
		limitBytes,
		objectCount,
		overLimit: storageBytesUsed >= limitBytes,
		storageBytesUsed,
		tier,
		usagePercent: Math.min(usagePercent, 1),
		warning: usagePercent >= USAGE_WARNING_THRESHOLD,
	};
}

// ──────────────────────────────────────────
// Enforcement
// ──────────────────────────────────────────

/**
 * Check all active PDS instances and suspend any that exceed their
 * storage quota. Called by the hourly metering cron job.
 */
export async function enforceQuotas(): Promise<void> {
	const activeInstances = await db.client
		.select({
			id: pdsInstance.id,
			tier: pdsInstance.tier,
		})
		.from(pdsInstance)
		.where(eq(pdsInstance.status, 'active'));

	for (const instance of activeInstances) {
		try {
			const tier = instance.tier as 'free' | 'pro';
			const limitBytes = TIER_LIMITS[tier];

			// Get the latest usage
			const latestUsage = await db.client
				.select({ storageBytesUsed: blobUsage.storageBytesUsed })
				.from(blobUsage)
				.where(eq(blobUsage.pdsInstanceId, instance.id))
				.orderBy(blobUsage.date)
				.limit(1);

			const used = latestUsage[0]?.storageBytesUsed ?? 0;

			if (used >= limitBytes) {
				await db.client
					.update(pdsInstance)
					.set({
						provisioningError: `Storage quota exceeded: ${formatBytes(used)} used of ${formatBytes(limitBytes)} limit. Upgrade to continue.`,
						status: 'suspended',
						updatedAt: new Date(),
					})
					.where(eq(pdsInstance.id, instance.id));

				console.log(
					`Suspended PDS ${instance.id}: ${formatBytes(used)} / ${formatBytes(limitBytes)}`,
				);
			}
		} catch (error) {
			console.error(`Quota enforcement failed for PDS ${instance.id}:`, error);
		}
	}
}

/**
 * Reactivate a suspended PDS if it's now under quota (e.g., after upgrade).
 */
export async function reactivateIfUnderQuota(pdsId: string): Promise<boolean> {
	const instance = await db.client.query.pdsInstance.findFirst({
		where: eq(pdsInstance.id, pdsId),
	});

	if (!instance || instance.status !== 'suspended') return false;

	const tier = instance.tier as 'free' | 'pro';
	const limitBytes = TIER_LIMITS[tier];

	const latestUsage = await db.client
		.select({ storageBytesUsed: blobUsage.storageBytesUsed })
		.from(blobUsage)
		.where(eq(blobUsage.pdsInstanceId, pdsId))
		.orderBy(blobUsage.date)
		.limit(1);

	const used = latestUsage[0]?.storageBytesUsed ?? 0;

	if (used < limitBytes) {
		await db.client
			.update(pdsInstance)
			.set({
				provisioningError: null,
				status: 'active',
				updatedAt: new Date(),
			})
			.where(eq(pdsInstance.id, pdsId));
		return true;
	}

	return false;
}

function formatBytes(bytes: number): string {
	if (bytes === 0) return '0 B';
	const units = ['B', 'KB', 'MB', 'GB', 'TB'];
	const i = Math.floor(Math.log(bytes) / Math.log(1024));
	return `${(bytes / 1024 ** i).toFixed(1)} ${units[i]}`;
}
