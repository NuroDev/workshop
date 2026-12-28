const MIB = 1_024 * 1_024;

/**
 * R2 accepts no smaller part, except the last one.
 */
export const PART_SIZE = 5 * MIB;

export const LEASE_SECONDS = 15 * 60;

export const GRACE_SECONDS = 10 * 60;

export interface Limits {
	blob: number;
	deadlineMs: number;
	fetch: number;
	headers: number;
	key: number;
	metadata: number;
	store: number;
	value: number;
}

export const LIMITS = {
	blob: 64 * MIB,
	deadlineMs: 120_000,
	fetch: 40 * 1_024,
	headers: 8 * 1_024,
	key: 16 * 1_024,
	metadata: 5 * MIB,
	store: 72 * MIB,
	value: 4 * MIB,
} as const satisfies Limits;
