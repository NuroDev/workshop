import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { createMiddleware } from 'hono/factory';
import { customDomains, tenants } from '~/db/control-plane-schema';
import * as tenantSchema from '~/db/schema';
import type { Context, ErrorResponse } from '~/types';

export function tenantMiddleware() {
	return createMiddleware<Context>(async (c, next) => {
		const host = c.req.header('host') ?? '';
		let tenantSlug: string | undefined;

		// Resolve from subdomain: coach-mike.ptprohub.com
		if (host.endsWith('.ptprohub.com')) {
			const parts = host.split('.');
			if (parts.length >= 3) {
				tenantSlug = parts[0];
			}
		}

		const db = c.var.controlPlaneDb;

		// If not a subdomain, check custom domains table
		if (!tenantSlug) {
			const domainRecord = await db
				.select({ tenantId: customDomains.tenantId })
				.from(customDomains)
				.where(eq(customDomains.hostname, host))
				.get();

			if (domainRecord) {
				// Look up tenant by ID instead of slug
				const tenant = await db
					.select()
					.from(tenants)
					.where(eq(tenants.id, domainRecord.tenantId))
					.get();

				if (!tenant || tenant.status !== 'active') {
					return c.json<ErrorResponse>(
						{
							data: null,
							error: { message: 'Tenant not found or inactive' },
						},
						404,
					);
				}

				// For local dev, create a mock D1 binding
				// In production, this would use the CF API to get the tenant D1
				const tenantDb = drizzle(c.env.CONTROL_PLANE_DB, {
					schema: tenantSchema,
				});

				c.set('tenant', tenant);
				c.set('tenantDb', tenantDb);

				return next();
			}
		}

		// Also support X-Tenant-Slug header for local dev / API testing
		if (!tenantSlug) {
			tenantSlug = c.req.header('x-tenant-slug') ?? undefined;
		}

		if (!tenantSlug) {
			return c.json<ErrorResponse>(
				{
					data: null,
					error: { message: 'Tenant not found' },
				},
				404,
			);
		}

		const tenant = await db
			.select()
			.from(tenants)
			.where(eq(tenants.slug, tenantSlug))
			.get();

		if (!tenant || tenant.status !== 'active') {
			return c.json<ErrorResponse>(
				{
					data: null,
					error: { message: 'Tenant not found or inactive' },
				},
				404,
			);
		}

		// TODO: In production, use CF D1 HTTP API to get tenant DB by tenant.d1DatabaseId
		// For now, use the control plane DB as a stand-in during local dev
		const tenantDb = drizzle(c.env.CONTROL_PLANE_DB, {
			schema: tenantSchema,
		});

		c.set('tenant', tenant);
		c.set('tenantDb', tenantDb);

		await next();
	});
}
