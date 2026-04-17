import { DurableObject } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { adapterFor } from '~/adapters/registry';
import type { AdapterContext, StockSnapshot } from '~/adapters/types';
import {
	AttemptOutcome,
	MIN_INTERVAL_SECONDS,
	ProductMode,
	ProductState,
} from '~/constants';
import { db } from '~/db';
import { attempts, products } from '~/db/schema';
import {
	buildAdapterErrorEmbed,
	buildCheckoutFailEmbed,
	buildCheckoutSuccessEmbed,
	buildStockFoundEmbed,
	buildStockLostEmbed,
	sendDiscordEmbed,
} from '~/utils/discord';
import { generateId } from '~/utils/id';
import { loadProfile } from '~/utils/profile';

interface PersistedState {
	lastCheckedAt: number | null;
	lastState: (typeof ProductState)[keyof typeof ProductState];
	productId: string | null;
}

const STATE_KEY = 'state';

/**
 * ProductWatcher — one DO instance per tracked product id.
 *
 * Lifecycle:
 *   - First hit to `/start?id=<productId>` binds the DO to a product id and
 *     schedules the first alarm.
 *   - `alarm()` polls the adapter, diffs state, writes an `attempts` row,
 *     fires Discord on state change, then re-schedules itself using the
 *     product's current `intervalSeconds`.
 *   - `/stop` cancels the alarm so a deactivated product stops polling.
 *
 * The DO uses alarm storage (no D1 tables for its own state), which gives
 * sub-minute granularity the cron-based approach can't reach.
 */
export class ProductWatcher extends DurableObject<Env> {
	private async loadState(): Promise<PersistedState> {
		const existing = (await this.ctx.storage.get<PersistedState>(STATE_KEY)) ?? {
			lastCheckedAt: null,
			lastState: ProductState.UNKNOWN,
			productId: null,
		};
		return existing;
	}

	private async saveState(next: PersistedState): Promise<void> {
		await this.ctx.storage.put(STATE_KEY, next);
	}

	async fetch(request: Request): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === '/start') {
			const productId = url.searchParams.get('id');
			if (!productId) return new Response('missing id', { status: 400 });
			const state = await this.loadState();
			await this.saveState({ ...state, productId });
			await this.ctx.storage.setAlarm(Date.now() + 1000);
			return new Response('ok');
		}
		if (url.pathname === '/stop') {
			await this.ctx.storage.deleteAlarm();
			return new Response('ok');
		}
		if (url.pathname === '/tick') {
			await this.alarm();
			return new Response('ok');
		}
		return new Response('not found', { status: 404 });
	}

	async alarm(): Promise<void> {
		const state = await this.loadState();
		if (!state.productId) return;

		const [product] = await db
			.select()
			.from(products)
			.where(eq(products.id, state.productId))
			.limit(1);

		if (!product || !product.active) {
			await this.ctx.storage.deleteAlarm();
			return;
		}

		const adapter = adapterFor(product.site);
		const ctx: AdapterContext = {
			env: this.env,
			fetch,
			product,
			profile: null,
		};

		const started = Date.now();
		const result = await adapter.checkStock(ctx);
		const durationMs = Date.now() - started;

		await this.handleResult(state, product, result, durationMs);

		const nextMs = Math.max(product.intervalSeconds, MIN_INTERVAL_SECONDS) * 1000;
		await this.ctx.storage.setAlarm(Date.now() + nextMs);
	}

	private async handleResult(
		state: PersistedState,
		product: typeof products.$inferSelect,
		result: Awaited<ReturnType<ReturnType<typeof adapterFor>['checkStock']>>,
		durationMs: number,
	): Promise<void> {
		const now = Date.now();

		if (result.isErr()) {
			const err = result.error;
			await db.insert(attempts).values({
				durationMs,
				errorMessage: err.message,
				id: generateId(),
				metaJson: JSON.stringify({ tag: err._tag }),
				outcome: AttemptOutcome.ERROR,
				productId: product.id,
			});
			await sendDiscordEmbed(
				this.env.DISCORD_WEBHOOK_URL,
				buildAdapterErrorEmbed(product, err),
			);
			await db
				.update(products)
				.set({ lastCheckedAt: now, updatedAt: now })
				.where(eq(products.id, product.id));
			return;
		}

		const snapshot = result.value;
		const nextState = snapshot.inStock
			? ProductState.IN_STOCK
			: ProductState.OUT_OF_STOCK;
		const stateChanged = state.lastState !== nextState;

		await db.insert(attempts).values({
			durationMs,
			id: generateId(),
			metaJson: JSON.stringify({ snapshot }),
			outcome: snapshot.inStock
				? AttemptOutcome.STOCK_DETECTED
				: AttemptOutcome.STOCK_MISSED,
			priceCents: snapshot.priceCents ?? null,
			productId: product.id,
		});

		await db
			.update(products)
			.set({
				lastCheckedAt: now,
				lastInStockAt: snapshot.inStock ? now : product.lastInStockAt,
				lastState: nextState,
				title: snapshot.title ?? product.title,
				updatedAt: now,
			})
			.where(eq(products.id, product.id));

		if (stateChanged) {
			const embed = snapshot.inStock
				? buildStockFoundEmbed(product, snapshot)
				: buildStockLostEmbed(product);
			await sendDiscordEmbed(this.env.DISCORD_WEBHOOK_URL, embed);
		}

		if (snapshot.inStock && product.mode === ProductMode.AUTO) {
			await this.attemptPurchase(product, snapshot);
		}

		await this.saveState({
			...state,
			lastCheckedAt: now,
			lastState: nextState,
		});
	}

	private async attemptPurchase(
		product: typeof products.$inferSelect,
		snapshot: StockSnapshot,
	): Promise<void> {
		const inFlight = await this.ctx.storage.get<string>('inFlightAttemptId');
		if (inFlight) return; // Another purchase is already being submitted — skip.

		const adapter = adapterFor(product.site);
		if (!adapter.attemptPurchase) {
			await db.insert(attempts).values({
				durationMs: null,
				errorMessage: `Adapter ${adapter.slug} has no attemptPurchase`,
				id: generateId(),
				outcome: AttemptOutcome.CHECKOUT_FAIL,
				productId: product.id,
			});
			return;
		}

		const attemptId = generateId();
		await this.ctx.storage.put('inFlightAttemptId', attemptId);

		try {
			const profile = await loadProfile(product.profileId, this.env.ENCRYPTION_KEY);
			const started = Date.now();
			const result = await adapter.attemptPurchase(
				{ env: this.env, fetch, product, profile },
				snapshot,
			);
			const durationMs = Date.now() - started;

			if (result.isErr()) {
				const err = result.error;
				await db.insert(attempts).values({
					durationMs,
					errorMessage: err.message,
					id: attemptId,
					metaJson: JSON.stringify({
						step: (err as { step?: string }).step,
						tag: err._tag,
					}),
					outcome: AttemptOutcome.CHECKOUT_FAIL,
					productId: product.id,
				});
				await sendDiscordEmbed(
					this.env.DISCORD_WEBHOOK_URL,
					buildCheckoutFailEmbed(
						product,
						err.message,
						(err as { step?: string }).step ?? 'unknown',
					),
				);
				return;
			}

			const receipt = result.value;
			await db.insert(attempts).values({
				durationMs,
				id: attemptId,
				metaJson: JSON.stringify({ checkoutUrl: receipt.checkoutUrl }),
				orderRef: receipt.orderRef,
				outcome: AttemptOutcome.CHECKOUT_SUCCESS,
				priceCents: receipt.priceCents ?? null,
				productId: product.id,
			});
			await sendDiscordEmbed(
				this.env.DISCORD_WEBHOOK_URL,
				buildCheckoutSuccessEmbed(
					product,
					receipt.priceCents,
					receipt.orderRef,
					durationMs,
				),
			);
		} finally {
			await this.ctx.storage.delete('inFlightAttemptId');
		}
	}
}
