import { describe, expect, it } from 'vitest';

import { isAvailable, selectNewlyAvailable } from '../../src/lib/availability';
import { parseListing } from '../../src/lib/tnew';
import { buildListingHtml } from '../fixtures/listing';

const performances = parseListing(buildListingHtml()).unwrap();
const [soldOut, errored, alsoSoldOut, limited, good] = performances;

describe('isAvailable', () => {
	it('counts a performance with seats as available', () => {
		expect(isAvailable(limited!)).toBe(true);
		expect(isAvailable(good!)).toBe(true);
	});

	it('rejects a sold-out performance', () => {
		expect(isAvailable(soldOut!)).toBe(false);
	});

	it('rejects a performance whose availability could not be resolved', () => {
		expect(isAvailable(errored!)).toBe(false);
	});
});

describe('selectNewlyAvailable', () => {
	it('returns every available performance on a first run', () => {
		expect(
			selectNewlyAvailable(performances, new Set()).map((p) => p.id),
		).toStrictEqual([limited!.id, good!.id]);
	});

	it('ignores performances that already had seats last run', () => {
		expect(
			selectNewlyAvailable(performances, new Set([limited!.id])).map((p) => p.id),
		).toStrictEqual([good!.id]);
	});

	it('stays quiet when nothing has changed', () => {
		const previous = new Set([limited!.id, good!.id]);

		expect(selectNewlyAvailable(performances, previous)).toStrictEqual([]);
	});

	it('announces a performance again after it sold out and reopened', () => {
		// It was available, sold out (so dropped from the stored snapshot), and now
		// has seats again.
		expect(
			selectNewlyAvailable(performances, new Set([good!.id])).map((p) => p.id),
		).toStrictEqual([limited!.id]);
	});

	it('does not resurrect a still-sold-out performance', () => {
		const previous = new Set([soldOut!.id, alsoSoldOut!.id, errored!.id]);

		expect(
			selectNewlyAvailable(performances, previous).map((p) => p.id),
		).toStrictEqual([limited!.id, good!.id]);
	});
});
