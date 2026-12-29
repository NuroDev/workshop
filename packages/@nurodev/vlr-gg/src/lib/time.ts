const siteTimeFormat = new Intl.DateTimeFormat('sv-SE', {
	dateStyle: 'short',
	timeStyle: 'medium',
	timeZone: 'America/New_York',
});

/**
 * Converts a time from the site to UTC. The site keeps it in `data-utc-ts`, but the time
 * is US Eastern.
 */
export function parseEasternTime(time: string): string | null {
	const local = time.replace(' ', 'T');
	const daylight = new Date(`${local}-04:00`);
	if (Number.isNaN(daylight.getTime())) return null;

	const date =
		siteTimeFormat.format(daylight) === time ? daylight : new Date(`${local}-05:00`);
	return date.toISOString();
}

/**
 * Converts a length of time, such as `49:38` or `1:02:03`, to seconds.
 */
export function parseDuration(text: string): number | null {
	if (!/^\d+(?::\d{2}){1,2}$/u.test(text)) return null;

	return text.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}
