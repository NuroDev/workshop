import site from '@nurodev/astro/site';

/**
 * Whether a date is the site owner's birthday, in the visitor's time zone.
 */
export function isBirthday(date: Date): boolean {
	return (
		date.getDate() === site.birthday.day &&
		date.getMonth() + 1 === site.birthday.month
	);
}
