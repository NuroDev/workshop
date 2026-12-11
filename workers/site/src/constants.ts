// Place any global data in this file.

import type { BirthdayDate } from '#/utils/birthday.ts';

export const SITE_TITLE = 'nuro';
export const SITE_DESCRIPTION = "Hey, I'm Ben ─ an engineer";
export const SITE_URL = 'https://nuro.dev';

export const SLOGAN: string | Array<string> = [
	'Crafting unique & beautiful experiences,',
	' one line of code at a time.',
];

/**
 * Inferred from the 1997-08-09 "Happy Birthday!" timeline event
 * (src/content/events/1997-08-09T00:00:00.000Z.json). Month and day are 1-based.
 */
export const BIRTHDAY: BirthdayDate = {
	day: 9,
	month: 8,
};

/**
 * Placeholder ID of the D1 database that keeps the posts collection. Not a real database.
 */
export const COLLECTIONS_DATABASE_ID = '00000000-0000-0000-0000-000000000000';
