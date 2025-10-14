import { z } from 'zod';

import type { SelectEvent } from '~/db/zod';
import { vlr } from '~/utils/client';
import { parseHtml, querySelector } from '~/utils/dom';

const EventDateRangeSchema = z.string().transform((val, ctx) => {
	// Format 1: "Sep 12, 2025 - Oct 5, 2025"
	const fullRangeMatch = val.match(
		/^([A-Za-z]+)\s+(\d+),\s+(\d{4})\s+-\s+([A-Za-z]+)\s+(\d+),\s+(\d{4})$/,
	);
	if (fullRangeMatch) {
		const [, startMonth, startDay, startYear, endMonth, endDay, endYear] =
			fullRangeMatch;
		const start = new Date(`${startMonth} ${startDay}, ${startYear}`);
		const end = new Date(`${endMonth} ${endDay}, ${endYear}`);

		if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
			ctx.addIssue({
				code: 'custom',
				message: 'Invalid date values',
			});
			return z.NEVER;
		}

		return {
			start,
			end,
		};
	}

	// Format 2: "Jun 23 - 27, 2022"
	const sameMonthMatch = val.match(/^([A-Za-z]+)\s+(\d+)\s+-\s+(\d+),\s+(\d{4})$/);
	if (sameMonthMatch) {
		const [, month, startDay, endDay, year] = sameMonthMatch;
		const start = new Date(`${month} ${startDay}, ${year}`);
		const end = new Date(`${month} ${endDay}, ${year}`);

		if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
			ctx.addIssue({
				code: 'custom',
				message: 'Invalid date values',
			});
			return z.NEVER;
		}

		return {
			start,
			end,
		};
	}

	// Format 3: "Jun 30, 2022"
	const singleDateMatch = val.match(/^([A-Za-z]+)\s+(\d+),\s+(\d{4})$/);
	if (singleDateMatch) {
		const [, month, day, year] = singleDateMatch;
		const date = new Date(`${month} ${day}, ${year}`);

		if (Number.isNaN(date.getTime())) {
			ctx.addIssue({
				code: 'custom',
				message: 'Invalid date value',
			});
			return z.NEVER;
		}

		return {
			start: date,
			end: date,
		};
	}

	// Format 4: "Jan 2 – TBD" (start date without year, end is TBD)
	const tbdMatch = val.match(/^([A-Za-z]+)\s+(\d+)\s+[–-]\s+TBD$/i);
	if (tbdMatch) {
		const [, month, day] = tbdMatch;
		const now = new Date();
		const currentYear = now.getFullYear();

		// If the date is in the past, assume next year
		let start = new Date(`${month} ${day}, ${currentYear}`);
		if (start < now) start = new Date(`${month} ${day}, ${currentYear + 1}`);

		if (Number.isNaN(start.getTime())) {
			ctx.addIssue({
				code: 'custom',
				message: 'Invalid date value',
			});
			return z.NEVER;
		}

		return {
			start,
			end: null,
		};
	}

	ctx.addIssue({
		code: 'custom',
		message: 'Invalid date range format',
	});

	return z.NEVER;
});

// TODO(@nurodev): Add JSDoc comments
export async function getEventDatesFromCard(id: SelectEvent['id']): Promise<{
	dateStart: SelectEvent['dateStart'];
	dateEnd: SelectEvent['dateEnd'];
}> {
	const response = await vlr.event[':id'].$get({
		param: {
			id: id.toString(),
		},
	});
	if (!response.ok) throw new Error('Failed to fetch event page');

	const html = await response.text();
	const doc = parseHtml(html);

	const [dateElement] = querySelector(
		doc,
		'.event-desc-items .event-desc-item .event-desc-item-value',
	)?.children ?? [null];
	if (!dateElement) throw new Error('No date element found in card');

	// @ts-expect-error The `data` property does exist but is not typed
	const data = dateElement.data;
	const value = (data as string)?.trim() ?? null;
	const parsedValue = EventDateRangeSchema.safeParse(value);
	if (!parsedValue.success) throw new Error('Failed to parse event dates');

	return {
		dateStart: parsedValue.data.start,
		dateEnd: parsedValue.data.end,
	};
}
