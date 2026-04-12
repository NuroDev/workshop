import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { RouteTag } from '~/constants';
import { clients } from '~/db/schema';
import { ErrorResponseSchema } from '~/schemas';
import type { Context } from '~/types';
import { defaultHook } from '~/utils/hono';
import { generateId } from '~/utils/id';

interface ImportRow {
	dateOfBirth?: string;
	email?: string;
	firstName: string;
	gender?: string;
	lastName: string;
	notes?: string;
	phone?: string;
}

function parseCSV(text: string): Array<Record<string, string>> {
	const lines = text.trim().split('\n');
	if (lines.length < 2) return [];

	const headers = lines[0]!.split(',').map((h) => h.trim().replace(/^["']|["']$/g, ''));

	return lines.slice(1).map((line) => {
		const values = line.split(',').map((v) => v.trim().replace(/^["']|["']$/g, ''));
		const row: Record<string, string> = {};
		headers.forEach((header, i) => {
			if (values[i]) row[header] = values[i];
		});
		return row;
	});
}

function mapRow(row: Record<string, string>): ImportRow | null {
	// Support common CSV header variations
	const firstName =
		row['firstName'] ?? row['first_name'] ?? row['First Name'] ?? row['first name'];
	const lastName =
		row['lastName'] ?? row['last_name'] ?? row['Last Name'] ?? row['last name'];

	if (!firstName || !lastName) return null;

	return {
		dateOfBirth:
			row['dateOfBirth'] ?? row['date_of_birth'] ?? row['DOB'] ?? row['dob'],
		email: row['email'] ?? row['Email'],
		firstName,
		gender: row['gender'] ?? row['Gender'],
		lastName,
		notes: row['notes'] ?? row['Notes'],
		phone: row['phone'] ?? row['Phone'] ?? row['phone_number'],
	};
}

export const importRoute = new OpenAPIHono<Context>({ defaultHook }).openapi(
	createRoute({
		method: 'post',
		path: '/clients/import',
		responses: {
			200: {
				content: {
					'application/json': {
						schema: z.object({
							data: z.object({
								created: z.number(),
								errors: z.number(),
								skipped: z.number(),
								total: z.number(),
							}),
							error: z.null(),
						}),
					},
				},
				description: 'Import Complete',
			},
			400: {
				content: { 'application/json': { schema: ErrorResponseSchema } },
				description: 'Invalid CSV',
			},
		},
		tags: [RouteTag.CLIENTS],
	}),
	async (c) => {
		const formData = await c.req.parseBody();
		const file = formData['file'];

		let csvText: string;
		if (file instanceof File) {
			csvText = await file.text();
		} else if (typeof file === 'string') {
			csvText = file;
		} else {
			// Try raw body as text
			csvText = await c.req.text();
		}

		if (!csvText.trim()) {
			return c.json(
				{
					data: null,
					error: {
						message:
							'No CSV data provided. Send as form data with key "file" or as raw text body.',
					},
				},
				400,
			);
		}

		const rows = parseCSV(csvText);
		if (rows.length === 0) {
			return c.json(
				{
					data: null,
					error: {
						message: 'CSV must have a header row and at least one data row.',
					},
				},
				400,
			);
		}

		const trainerId = c.var.user?.id ?? 'system';
		const now = new Date();
		let created = 0;
		let skipped = 0;
		let errors = 0;

		for (const row of rows) {
			const mapped = mapRow(row);
			if (!mapped) {
				skipped++;
				continue;
			}

			try {
				await c.var.tenantDb
					.insert(clients)
					.values({
						createdAt: now,
						dateOfBirth: mapped.dateOfBirth,
						email: mapped.email,
						firstName: mapped.firstName,
						gender: mapped.gender as
							| 'female'
							| 'male'
							| 'other'
							| 'prefer_not_to_say'
							| undefined,
						id: generateId('client'),
						lastName: mapped.lastName,
						notes: mapped.notes,
						phone: mapped.phone,
						trainerId,
						updatedAt: now,
					})
					.run();
				created++;
			} catch {
				errors++;
			}
		}

		return c.json(
			{
				data: {
					created,
					errors,
					skipped,
					total: rows.length,
				},
				error: null,
			},
			200,
		);
	},
);
