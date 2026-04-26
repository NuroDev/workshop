import { feature, plan } from '@paykitjs/workers';

// --- Features ---

export const storage = feature({ id: 'storage', type: 'metered' });
export const uploads = feature({ id: 'uploads', type: 'metered' });
export const sharedLinks = feature({ id: 'shared-links', type: 'metered' });
export const versionHistory = feature({ id: 'version-history', type: 'boolean' });
export const prioritySupport = feature({ id: 'priority-support', type: 'boolean' });

// --- Plans ---

export const freePlan = plan({
	default: true,
	group: 'main',
	id: 'free',
	includes: [
		storage({ limit: 500, reset: 'month' }),
		uploads({ limit: 50, reset: 'month' }),
		sharedLinks({ limit: 5, reset: 'month' }),
	],
	name: 'Free',
});

export const proPlan = plan({
	group: 'main',
	id: 'pro',
	includes: [
		storage({ limit: 50_000, reset: 'month' }),
		uploads({ limit: 5_000, reset: 'month' }),
		sharedLinks({ limit: 100, reset: 'month' }),
		versionHistory(),
	],
	name: 'Pro',
	price: {
		amount: 9.99,
		interval: 'month',
	},
});

export const ultraPlan = plan({
	group: 'main',
	id: 'ultra',
	includes: [
		storage({ limit: 500_000, reset: 'month' }),
		uploads({ limit: 50_000, reset: 'month' }),
		sharedLinks({ limit: 1_000, reset: 'month' }),
		versionHistory(),
		prioritySupport(),
	],
	name: 'Ultra',
	price: {
		amount: 29.99,
		interval: 'month',
	},
});

export const plans = [freePlan, proPlan, ultraPlan] as const;
