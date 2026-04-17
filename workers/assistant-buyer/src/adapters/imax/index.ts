import { attemptPurchase } from '~/adapters/imax/checkout';
import { checkStock } from '~/adapters/imax/stock';
import type { StoreAdapter } from '~/adapters/types';

export const imaxAdapter: StoreAdapter = {
	attemptPurchase,
	checkStock,
	slug: 'imax',
};
