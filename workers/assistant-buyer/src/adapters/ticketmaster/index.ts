import { Result } from 'better-result';
import { checkStock as checkStockImpl } from '~/adapters/ticketmaster/availability';
import {
	type AdapterContext,
	type AdapterError,
	type StockSnapshot,
	type StoreAdapter,
} from '~/adapters/types';

export const ticketmasterAdapter: StoreAdapter = {
	async checkStock(ctx: AdapterContext): Promise<Result<StockSnapshot, AdapterError>> {
		return checkStockImpl(ctx);
	},
	slug: 'ticketmaster',
};
