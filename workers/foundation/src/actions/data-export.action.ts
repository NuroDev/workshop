import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { env } from 'cloudflare:workers';
import { and, desc, eq, gt } from 'drizzle-orm';
import { nanoid } from 'nanoid';

import { db } from '#db/index';
import * as schema from '#db/schema/index';
import { getAuth } from '#lib/auth/server';
import { EXPORT_RATE_LIMIT_MS, EXPORT_RETENTION_MS } from '#lib/data-export';
import { ID_PREFIXES } from '#lib/id-prefixes';

const FRESH_SESSION_MS = 60 * 60 * 1000; // 1 hour

/**
 * Thrown when a user requests a data export within the rate-limit window
 */
export class DataExportRateLimitError extends Error {
	constructor() {
		super('You can only request one data export every 24 hours.');
		this.name = 'DataExportRateLimitError';
	}
}

/**
 * Thrown when the current session is too old to authorise a data export request
 */
export class DataExportStaleSessionError extends Error {
	constructor() {
		super('Please re-authenticate to request a data export.');
		this.name = 'DataExportStaleSessionError';
	}
}

export interface RecentExport {
	completedAt: Date | null;
	createdAt: Date;
	downloadUrl: string | null;
	expiresAt: Date;
	id: string;
	sizeBytes: number | null;
	status: 'pending' | 'running' | 'ready' | 'failed' | 'expired';
}

export const requestDataExport = createServerFn({ method: 'POST' }).handler(
	async (): Promise<{ exportId: string }> => {
		const headers = getRequestHeaders();
		const auth = getAuth();

		const session = await auth.api.getSession({ headers });
		if (!session) throw new Error('Unauthorized');

		const sessionCreatedAt = new Date(session.session.createdAt).getTime();
		if (sessionCreatedAt < Date.now() - FRESH_SESSION_MS)
			throw new DataExportStaleSessionError();

		const cutoff = new Date(Date.now() - EXPORT_RATE_LIMIT_MS);
		const recent = await db.client
			.select({ id: schema.dataExport.id })
			.from(schema.dataExport)
			.where(
				and(
					eq(schema.dataExport.userId, session.user.id),
					gt(schema.dataExport.createdAt, cutoff),
				),
			)
			.limit(1);
		if (recent.length > 0) throw new DataExportRateLimitError();

		const now = new Date();
		const exportId = `${ID_PREFIXES.dataExport}_${nanoid()}`;

		await db.client.insert(schema.dataExport).values({
			createdAt: now,
			expiresAt: new Date(now.getTime() + EXPORT_RETENTION_MS),
			id: exportId,
			status: 'pending',
			userId: session.user.id,
		});

		const instance = await env.DATA_EXPORT_WORKFLOW.create({
			id: exportId,
			params: { exportId, userId: session.user.id },
		});
		await db.client
			.update(schema.dataExport)
			.set({ workflowInstanceId: instance.id })
			.where(eq(schema.dataExport.id, exportId));

		return { exportId };
	},
);

export const listRecentExports = createServerFn({ method: 'GET' }).handler(
	async (): Promise<Array<RecentExport>> => {
		const headers = getRequestHeaders();
		const auth = getAuth();

		const session = await auth.api.getSession({ headers });
		if (!session) return [];

		const rows = await db.client
			.select({
				completedAt: schema.dataExport.completedAt,
				createdAt: schema.dataExport.createdAt,
				downloadToken: schema.dataExport.downloadToken,
				expiresAt: schema.dataExport.expiresAt,
				id: schema.dataExport.id,
				sizeBytes: schema.dataExport.sizeBytes,
				status: schema.dataExport.status,
			})
			.from(schema.dataExport)
			.where(eq(schema.dataExport.userId, session.user.id))
			.orderBy(desc(schema.dataExport.createdAt))
			.limit(5);

		return rows.map((row) => ({
			completedAt: row.completedAt,
			createdAt: row.createdAt,
			downloadUrl:
				row.status === 'ready' && row.downloadToken && row.expiresAt > new Date()
					? `/api/export/${row.downloadToken}`
					: null,
			expiresAt: row.expiresAt,
			id: row.id,
			sizeBytes: row.sizeBytes,
			status: row.status,
		}));
	},
);
