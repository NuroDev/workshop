import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '~/db';
import { blobUsage, pdsInstance } from '~/db/schema';
import { enforceQuotas } from '~/lib/billing';

interface R2BucketUsageResponse {
	errors: Array<{ message: string }>;
	result: {
		objectCount: number;
		payloadSize: number;
	};
	success: boolean;
}

/**
 * Meter blob storage usage for all active PDS instances,
 * then enforce storage quotas (suspend any over-limit instances).
 */
export async function meterBlobUsageAndEnforceQuotas(): Promise<void> {
	await meterBlobUsage();
	await enforceQuotas();
}

/**
 * Meter blob storage usage for all active PDS instances.
 * Queries the Cloudflare R2 API for each tenant's bucket usage,
 * then upserts a daily snapshot into the blob_usage table.
 */
async function meterBlobUsage(): Promise<void> {
	const instances = await db.client
		.select({
			id: pdsInstance.id,
			r2BucketName: pdsInstance.r2BucketName,
		})
		.from(pdsInstance)
		.where(eq(pdsInstance.status, 'active'));

	const today = new Date().toISOString().split('T')[0];
	const now = new Date();

	for (const instance of instances) {
		try {
			const usage = await getBucketUsage(instance.r2BucketName);
			if (!usage) continue;

			await db.client
				.insert(blobUsage)
				.values({
					createdAt: now,
					date: today,
					id: `bu_${nanoid()}`,
					objectCount: usage.objectCount,
					pdsInstanceId: instance.id,
					storageBytesUsed: usage.payloadSize,
				})
				.onConflictDoUpdate({
					set: {
						objectCount: usage.objectCount,
						storageBytesUsed: usage.payloadSize,
					},
					target: [blobUsage.pdsInstanceId, blobUsage.date],
				});
		} catch (error) {
			console.error(`Blob metering failed for ${instance.r2BucketName}:`, error);
		}
	}
}

/**
 * Get usage stats for an R2 bucket via the Cloudflare API.
 */
async function getBucketUsage(
	bucketName: string,
): Promise<{ objectCount: number; payloadSize: number } | null> {
	const response = await fetch(
		`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/r2/buckets/${bucketName}/usage`,
		{
			headers: {
				Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
			},
		},
	);

	if (!response.ok) {
		console.error(
			`R2 usage API failed for bucket "${bucketName}": ${response.status}`,
		);
		return null;
	}

	const data = (await response.json()) as R2BucketUsageResponse;
	if (!data.success) return null;

	return {
		objectCount: data.result.objectCount,
		payloadSize: data.result.payloadSize,
	};
}
