import { ScheduleController, createTask } from '@nurodev/worker-utils';
import { eq } from 'drizzle-orm';
import { ProductPriority } from '~/constants';
import { db } from '~/db';
import { products } from '~/db/schema';
import { startWatcher, stopWatcher, tickWatcher } from '~/utils/watcher';

/**
 * Cron (every minute):
 *   - Start a ProductWatcher DO for every active product (idempotent; the DO
 *     no-ops if already scheduled).
 *   - Stop watchers for inactive products.
 *   - For slow-tier products, kick a `/tick` this minute — they don't need
 *     the DO alarm loop.
 */
export const scheduled = new ScheduleController().task(
	'* * * * *',
	createTask(async ({ env }) => {
		const rows = await db.select().from(products);
		await Promise.all(
			rows.map(async (product) => {
				if (!product.active) {
					await stopWatcher(env.PRODUCT_WATCHER, product.id);
					return;
				}
				if (product.priority === ProductPriority.SLOW) {
					await tickWatcher(env.PRODUCT_WATCHER, product.id);
					return;
				}
				await startWatcher(env.PRODUCT_WATCHER, product.id);
			}),
		);
		await db
			.update(products)
			.set({ updatedAt: Date.now() })
			.where(eq(products.active, false));
	}),
);
