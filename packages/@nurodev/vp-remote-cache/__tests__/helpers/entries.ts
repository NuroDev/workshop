import { env } from 'cloudflare:workers';

import { getScope, publish, reserve } from '#/lib/database.ts';
import type { Publication, Reservation } from '#/lib/database.ts';
import { bytesOf } from '#/tests/helpers/bytes.ts';

export const KEY = bytesOf('key');
export const SCOPE_ID = 'workshop';
export const SECONDARY_KEY = bytesOf('secondary');

/**
 * Reads the clock in seconds, as a token and D1 do.
 */
export function getUnixTime(): number {
	return Math.floor(Date.now() / 1_000);
}

/**
 * Reserves room in the namespace.
 */
export async function reserveBytes(
	bytes = 100,
	tokenExp = getUnixTime() + 300,
): Promise<Reservation> {
	const scope = await getScope(env.INDEX, SCOPE_ID);
	if (scope.isErr()) throw scope.error;

	const reserved = await reserve(env.INDEX, {
		bytes,
		scope: scope.value,
		tokenExp,
	});
	if (reserved.isErr()) throw reserved.error;

	return reserved.value;
}

/**
 * Describes an entry of 10 bytes without a blob.
 */
export function buildPublication(
	reservation: Reservation,
	overrides: Partial<Publication> = {},
): Publication {
	return {
		blobId: null,
		blobSize: 0,
		key: KEY,
		reservationId: reservation.id,
		secondaryKey: SECONDARY_KEY,
		valueSize: 10,
		...overrides,
	};
}

/**
 * Publishes an entry with its two objects, and returns its blob ID.
 */
export async function publishEntry(
	overrides: Partial<Publication> = {},
): Promise<string> {
	const reservation = await reserveBytes();
	const blobId = crypto.randomUUID();
	const publication = buildPublication(reservation, {
		blobId,
		...overrides,
	});
	await env.ARTIFACTS.put(
		reservation.valueObject,
		new Uint8Array(publication.valueSize),
	);
	await env.ARTIFACTS.put(reservation.blobObject, new Uint8Array(publication.blobSize));

	const published = await publish(env.INDEX, publication);
	if (published.isErr()) throw published.error;

	return blobId;
}
