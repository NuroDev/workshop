import {
	WorkflowEntrypoint,
	type WorkflowEvent,
	type WorkflowStep,
} from 'cloudflare:workers';
import { eq } from 'drizzle-orm';

import { db } from '#db/index';
import * as schema from '#db/schema/index';
import { DataExportReadyEmail } from '#emails/data-export-ready';
import {
	buildExportZip,
	buildR2KeyForExport,
	gatherUserData,
	signDownloadToken,
} from '#lib/data-export';
import { sendEmail } from '#lib/email';

export interface DataExportWorkflowParams {
	exportId: string;
	userId: string;
}

/**
 * Workflow that gathers a user's data, uploads a zip to R2, and emails a download link
 */
export class DataExportWorkflow extends WorkflowEntrypoint<
	Env,
	DataExportWorkflowParams
> {
	async run(
		event: WorkflowEvent<DataExportWorkflowParams>,
		step: WorkflowStep,
	): Promise<void> {
		const { exportId, userId } = event.payload;

		try {
			await step.do('mark-running', async () => {
				await db.client
					.update(schema.dataExport)
					.set({ status: 'running' })
					.where(eq(schema.dataExport.id, exportId));
			});

			const { expiresAtMs, r2Key, sizeBytes, userEmail, userName } = await step.do(
				'build-and-upload',
				{
					retries: { backoff: 'exponential', delay: '2 seconds', limit: 3 },
					timeout: '5 minutes',
				},
				async () => {
					const gathered = await gatherUserData(
						db,
						this.env.BLOB_ASSETS,
						userId,
					);
					if (!gathered.profile) throw new Error(`User ${userId} not found`);

					const avatarBytes = new Map<string, Uint8Array>();
					for (const key of gathered.avatarKeys) {
						const object = await this.env.BLOB_ASSETS.get(key);
						if (!object) continue;
						avatarBytes.set(key, new Uint8Array(await object.arrayBuffer()));
					}

					const zipBytes = await buildExportZip(gathered, avatarBytes, {
						exportId,
						generatedAt: new Date(),
						userId,
					});

					const key = buildR2KeyForExport(userId, exportId);
					await this.env.BLOB_ASSETS.put(key, zipBytes, {
						httpMetadata: {
							contentType: 'application/zip',
						},
					});

					const [exportRow] = await db.client
						.select({ expiresAt: schema.dataExport.expiresAt })
						.from(schema.dataExport)
						.where(eq(schema.dataExport.id, exportId));
					if (!exportRow) throw new Error(`Export ${exportId} not found`);

					return {
						expiresAtMs: exportRow.expiresAt.getTime(),
						r2Key: key,
						sizeBytes: zipBytes.byteLength,
						userEmail: gathered.profile.email as string,
						userName: gathered.profile.name as string,
					};
				},
			);

			const token = await step.do('finalise', async () => {
				const signed = await signDownloadToken(
					this.env.BETTER_AUTH_SECRET,
					exportId,
					expiresAtMs,
				);
				await db.client
					.update(schema.dataExport)
					.set({
						completedAt: new Date(),
						downloadToken: signed,
						r2Key,
						sizeBytes,
						status: 'ready',
					})
					.where(eq(schema.dataExport.id, exportId));

				return signed;
			});

			await step.do(
				'email',
				{
					retries: {
						backoff: 'exponential',
						delay: '5 seconds',
						limit: 5,
					},
				},
				async () => {
					const url = `${this.env.BETTER_AUTH_URL}/api/export/${token}`;
					const result = await sendEmail({
						subject: 'Your data export is ready',
						template: DataExportReadyEmail({
							expiresAt: new Date(expiresAtMs),
							name: userName,
							url,
						}),
						to: userEmail,
					});
					if (result.isErr()) throw result.error;
				},
			);
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			console.error('[data-export] Export failed', {
				exportId,
				message,
				userId,
			});
			await db.client
				.update(schema.dataExport)
				.set({ errorMessage: message.slice(0, 500), status: 'failed' })
				.where(eq(schema.dataExport.id, exportId));
			throw err;
		}
	}
}
